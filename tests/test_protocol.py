import os
from dataclasses import replace

import pytest

from lma.protocol import (M1, M3, AuthError, Device, Server, Variant, handshake,
                          wire_sizes)
from lma import attacks

ID_D, ID_S = b"DEV00001", b"GATEWAY1"


def pair(v=Variant()):
    k = os.urandom(32)
    return Device(ID_D, ID_S, k, v), Server(ID_S, {ID_D: k}, v)


def test_handshake_agrees_on_key():
    d, s = pair()
    assert handshake(d, s) == d.session_key == s.sessions[ID_D]
    assert d.peer_authenticated and s.authenticated[ID_D] == 1


def test_wrong_key_rejected():
    d = Device(ID_D, ID_S, os.urandom(32))
    s = Server(ID_S, {ID_D: os.urandom(32)})
    with pytest.raises(AuthError):
        d.on_m2(s.on_m1(d.start()))


def test_unknown_device():
    _, s = pair()
    with pytest.raises(AuthError):
        s.on_m1(M1(b"XXXXXXXX", os.urandom(16)))


def test_m3_single_use():
    d, s = pair()
    m1 = d.start(); m3 = d.on_m2(s.on_m1(m1)); s.on_m3(m3)
    with pytest.raises(AuthError):
        s.on_m3(m3)


@pytest.mark.parametrize("exp", [attacks.replay_to_server, attacks.replay_to_device,
                                 attacks.reflection, attacks.forgery_guess,
                                 attacks.server_forgery_guess])
def test_full_protocol_resists(exp):
    assert exp(Variant(), 200)["successes"] == 0


def test_mitm_detected():
    assert attacks.mitm_modification(Variant(), 500)["undetected"] == 0


def test_ablations_are_vulnerable():
    v = Variant()
    assert attacks.replay_to_server(replace(v, server_nonce=False), 50)["successes"] == 50
    assert attacks.replay_to_device(replace(v, device_nonce=False), 50)["successes"] == 50
    assert attacks.reflection(replace(v, direction_labels=False), 50)["successes"] == 50


def test_sizes():
    assert wire_sizes() == {"M1": 25, "M2": 57, "M3": 41, "total": 123}
