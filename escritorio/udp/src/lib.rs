// Chirptenna Log — escucha UDP de WSJT-X, JTDX y compatibles.
// Solo recibe: no contesta ni manda nada. Los paquetes los interpreta nucleo/src/wsjtx.ts.
//
// Sin grupo se escucha solo en 127.0.0.1: nada de la red llega aquí. Con un grupo multicast
// (224.0.0.0 a 239.255.255.255) varios programas pueden recibir a la vez los mismos QSOs.
//
// Copyright (C) 2026 Chirptenna
// SPDX-License-Identifier: AGPL-3.0-or-later

use socket2::{Domain, Protocol, Socket, Type};
use std::io::{Error, ErrorKind, Result};
use std::net::{Ipv4Addr, SocketAddrV4, UdpSocket};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::Duration;

const MAGICO: [u8; 4] = [0xad, 0xbc, 0xcb, 0xda];

/// Latido, estado, cierre y QSO en ADIF, o un ADIF suelto. Lo demás (sobre todo las
/// decodificaciones, decenas cada 15 segundos) no se pasa a la ventana.
pub fn interesa(p: &[u8]) -> bool {
    if p.starts_with(&MAGICO) {
        return p.len() >= 12 && p[8..11] == [0, 0, 0] && matches!(p[11], 0 | 1 | 6 | 12);
    }
    p.iter().find(|b| !b.is_ascii_whitespace()) == Some(&b'<')
}

fn abrir(puerto: u16, grupo: Option<Ipv4Addr>) -> Result<UdpSocket> {
    let s = Socket::new(Domain::IPV4, Type::DGRAM, Some(Protocol::UDP))?;
    let ip = match grupo {
        Some(g) if !g.is_multicast() => {
            return Err(Error::new(ErrorKind::InvalidInput, "no es una dirección multicast"));
        }
        Some(_) => {
            s.set_reuse_address(true)?;
            Ipv4Addr::UNSPECIFIED
        }
        None => Ipv4Addr::LOCALHOST,
    };
    s.bind(&SocketAddrV4::new(ip, puerto).into())?;
    if let Some(g) = grupo {
        // WSJT-X puede mandar por la interfaz local o por la de red: basta con entrar en una.
        let local = s.join_multicast_v4(&g, &Ipv4Addr::LOCALHOST);
        let red = s.join_multicast_v4(&g, &Ipv4Addr::UNSPECIFIED);
        if local.is_err() {
            red?;
        }
    }
    // Con espera corta para poder parar el hilo.
    s.set_read_timeout(Some(Duration::from_millis(250)))?;
    Ok(s.into())
}

/// Escucha en un hilo. Al soltarla se cierra el puerto.
pub struct Escucha {
    parar: Arc<AtomicBool>,
    hilo: Option<JoinHandle<()>>,
    pub puerto: u16,
}

impl Escucha {
    pub fn nueva(puerto: u16, grupo: Option<Ipv4Addr>, recibir: impl Fn(&[u8]) + Send + 'static) -> Result<Self> {
        let socket = abrir(puerto, grupo)?;
        let puerto = socket.local_addr()?.port();
        let parar = Arc::new(AtomicBool::new(false));
        let fin = parar.clone();
        let hilo = std::thread::spawn(move || {
            let mut b = vec![0u8; 65536];
            while !fin.load(Ordering::Relaxed) {
                match socket.recv_from(&mut b) {
                    Ok((n, _)) if interesa(&b[..n]) => recibir(&b[..n]),
                    Ok(_) => {}
                    Err(e) if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) => {}
                    Err(_) => std::thread::sleep(Duration::from_millis(100)),
                }
            }
        });
        Ok(Self { parar, hilo: Some(hilo), puerto })
    }
}

impl Drop for Escucha {
    fn drop(&mut self) {
        self.parar.store(true, Ordering::Relaxed);
        if let Some(h) = self.hilo.take() {
            let _ = h.join();
        }
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use std::sync::mpsc::channel;

    fn paquete(tipo: u8) -> Vec<u8> {
        let mut p = MAGICO.to_vec();
        p.extend([0, 0, 0, 2, 0, 0, 0, tipo, 0, 0, 0, 0]);
        p
    }

    #[test]
    fn filtra_los_paquetes() {
        for t in [0, 1, 6, 12] {
            assert!(interesa(&paquete(t)));
        }
        assert!(!interesa(&paquete(2)));
        assert!(!interesa(&paquete(5)));
        assert!(!interesa(&MAGICO));
        assert!(!interesa(b"hola"));
        assert!(!interesa(b""));
        assert!(interesa(b"\n<call:5>EA1AA <eor>"));
    }

    #[test]
    fn recibe_y_suelta_el_puerto() {
        let (tx, rx) = channel();
        let e = Escucha::nueva(0, None, move |p| tx.send(p.to_vec()).unwrap()).unwrap();
        let puerto = e.puerto;
        let otro = UdpSocket::bind("127.0.0.1:0").unwrap();
        otro.send_to(&paquete(2), ("127.0.0.1", puerto)).unwrap();
        otro.send_to(&paquete(12), ("127.0.0.1", puerto)).unwrap();
        assert_eq!(rx.recv_timeout(Duration::from_secs(5)).unwrap(), paquete(12));
        // Ocupado mientras escucha; libre al soltarla.
        assert!(Escucha::nueva(puerto, None, |_| {}).is_err());
        drop(e);
        assert!(Escucha::nueva(puerto, None, |_| {}).is_ok());
    }

    #[test]
    fn el_grupo_tiene_que_ser_multicast() {
        assert!(Escucha::nueva(0, Some(Ipv4Addr::new(192, 168, 1, 5)), |_| {}).is_err());
    }

    #[test]
    fn dos_programas_comparten_el_multicast() {
        let g = Ipv4Addr::new(224, 0, 0, 1);
        let (tx_a, rx_a) = channel();
        let (tx_b, rx_b) = channel();
        let a = Escucha::nueva(0, Some(g), move |p| drop(tx_a.send(p.to_vec()))).unwrap();
        let _b = Escucha::nueva(a.puerto, Some(g), move |p| drop(tx_b.send(p.to_vec()))).unwrap();
        let s = Socket::new(Domain::IPV4, Type::DGRAM, Some(Protocol::UDP)).unwrap();
        s.set_multicast_if_v4(&Ipv4Addr::LOCALHOST).unwrap();
        s.send_to(&paquete(12), &SocketAddrV4::new(g, a.puerto).into()).unwrap();
        assert_eq!(rx_a.recv_timeout(Duration::from_secs(5)).unwrap(), paquete(12));
        assert_eq!(rx_b.recv_timeout(Duration::from_secs(5)).unwrap(), paquete(12));
    }
}
