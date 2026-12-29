import pytest
from fastapi.testclient import TestClient

from app.main import app, store


@pytest.fixture(autouse=True)
def reset_store():
    store.rooms.clear()
    yield
    store.rooms.clear()


def test_health_and_room_rest_crud():
    with TestClient(app) as client:
        assert client.get("/api/health").status_code == 200

        empty = client.get("/api/rooms/ui-sprint").json()
        assert empty["room_id"] == "ui-sprint"
        assert empty["elements"] == []

        sample = [{"id": "r1", "type": "rect", "x": 10, "y": 20, "w": 100, "h": 60}]
        put_res = client.put("/api/rooms/ui-sprint", json={"elements": sample})
        assert put_res.status_code == 200
        assert len(put_res.json()["elements"]) == 1
        assert put_res.json()["version"] == 2

        cleared = client.delete("/api/rooms/ui-sprint")
        assert cleared.status_code == 200
        assert cleared.json()["elements"] == []


def test_websocket_realtime_broadcast_and_room_isolation():
    with TestClient(app) as client:
        with client.websocket_connect("/ws/room-alpha?name=Maya") as ws_a, client.websocket_connect(
            "/ws/room-alpha?name=Alex"
        ) as ws_b, client.websocket_connect("/ws/room-beta?name=Other") as ws_other:
            welcome_a = ws_a.receive_json()
            welcome_b = ws_b.receive_json()
            ws_other.receive_json()

            assert welcome_a["type"] == "welcome"
            assert welcome_b["type"] == "welcome"

            joined_event = ws_a.receive_json()
            assert joined_event["type"] == "peer_joined"
            assert joined_event["peer"]["name"] == "Alex"

            # Upsert from Maya broadcasts to Alex in room-alpha
            shape = {"id": "card-1", "type": "rect", "x": 50, "y": 80, "w": 160, "h": 90}
            ws_a.send_json({"type": "upsert", "element": shape})
            msg_b = ws_b.receive_json()
            assert msg_b["type"] == "upsert"
            assert msg_b["element"]["id"] == "card-1"

            # Cursor update relays cleanly
            ws_b.send_json({"type": "cursor", "x": 120, "y": 240})
            cursor_a = ws_a.receive_json()
            assert cursor_a["type"] == "cursor"
            assert cursor_a["x"] == 120.0
            assert cursor_a["y"] == 240.0

            # Room beta stays completely isolated
            beta_state = client.get("/api/rooms/room-beta").json()
            assert beta_state["elements"] == []

            # Invalid message returns error without crashing room
            ws_a.send_json({"type": "unknown_op"})
            err = ws_a.receive_json()
            assert err["type"] == "error"

            # Delete removes element from room state and broadcasts
            ws_a.send_json({"type": "delete", "id": "card-1"})
            del_b = ws_b.receive_json()
            assert del_b["type"] == "delete"
            assert del_b["id"] == "card-1"
            assert client.get("/api/rooms/room-alpha").json()["elements"] == []
