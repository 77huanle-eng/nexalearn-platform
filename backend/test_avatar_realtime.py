import asyncio
import json
import os
import sys
import httpx
import websockets

BACKEND_URL = "http://127.0.0.1:8000"
WS_URL = "ws://127.0.0.1:8000"

async def test_avatar_realtime_sync():
    print("============================================================")
    print(" TESTING AVATAR & PROFILE REAL-TIME SYNCHRONIZATION")
    print("============================================================")

    # 1. Get access token for user
    from app.core.security import create_access_token
    from app.db.session import SessionLocal
    from app.models.user import User

    db = SessionLocal()
    user = db.query(User).filter(User.is_active == True).first()
    if not user:
        print("[FAIL] No active user found.")
        return False
    user_id = user.id
    role_val = getattr(user.role, "value", str(user.role))
    token = create_access_token(data={"sub": str(user.id), "role": role_val})
    db.close()
    print(f"Loaded User ID {user_id}: {user.full_name}")

    headers = {"Authorization": f"Bearer {token}"}
    ws_endpoint = f"{WS_URL}/ws/v1/events?token={token}"

    async with websockets.connect(ws_endpoint, origin="http://localhost:5173") as ws:
        init_raw = await asyncio.wait_for(ws.recv(), timeout=5.0)
        init_msg = json.loads(init_raw)
        assert init_msg.get("type") == "CONNECTED", f"Expected CONNECTED, got {init_msg}"
        print("[PASS] Realtime WebSocket connected successfully.")

        # Test A: Update Profile with new avatar URL (Preset AI Avatar / Custom URL tab)
        test_avatar_url = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300"
        async with httpx.AsyncClient(base_url=BACKEND_URL, timeout=10.0) as client:
            res = await client.put(
                "/api/v1/auth/me",
                headers=headers,
                json={"avatar_url": test_avatar_url},
            )
            assert res.status_code == 200, f"Update profile failed: {res.text}"
            print("[PASS] HTTP PUT /api/v1/auth/me succeeded.")

        # Wait for PROFILE_UPDATED on WebSocket
        event_received = None
        for _ in range(5):
            raw = await asyncio.wait_for(ws.recv(), timeout=5.0)
            msg = json.loads(raw)
            if msg.get("type") == "PROFILE_UPDATED":
                event_received = msg
                break

        assert event_received is not None, "PROFILE_UPDATED event was not received on WebSocket!"
        data = event_received.get("data", {})
        assert data.get("avatar_url") == test_avatar_url, f"avatar_url mismatch: {data}"
        assert data.get("user_id") == user_id, f"user_id mismatch: {data}"
        print(f"[PASS] Realtime PROFILE_UPDATED received over WebSocket: avatar_url={data.get('avatar_url')}")

        # Test B: Upload Avatar File (Device Upload tab)
        # Create a valid 1x1 PNG bytes
        png_1x1 = (
            b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
            b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\rIDATx\x9cc`\x00\x00\x00\x02"
            b"\x00\x01H\xaf\xa4q\x00\x00\x00\x00IEND\xaeB`\x82"
        )
        files = {"file": ("test_avatar.png", png_1x1, "image/png")}
        async with httpx.AsyncClient(base_url=BACKEND_URL, timeout=10.0) as client:
            res = await client.post(
                "/api/v1/auth/avatar",
                headers=headers,
                files=files,
            )
            assert res.status_code == 200, f"Upload avatar failed: {res.text}"
            uploaded_url = res.json().get("avatar_url")
            print(f"[PASS] HTTP POST /api/v1/auth/avatar succeeded: {uploaded_url}")

        # Wait for PROFILE_UPDATED on WebSocket
        upload_event = None
        for _ in range(5):
            raw = await asyncio.wait_for(ws.recv(), timeout=5.0)
            msg = json.loads(raw)
            if msg.get("type") == "PROFILE_UPDATED":
                upload_event = msg
                break

        assert upload_event is not None, "PROFILE_UPDATED not received after upload!"
        upload_data = upload_event.get("data", {})
        assert upload_data.get("avatar_url") == uploaded_url, f"Uploaded avatar_url mismatch: {upload_data}"
        print(f"[PASS] Realtime PROFILE_UPDATED received after upload: avatar_url={upload_data.get('avatar_url')}")

    print("============================================================")
    print(" ALL AVATAR REALTIME TESTS PASSED (100% VERIFIED)!")
    print("============================================================")
    return True

if __name__ == "__main__":
    sys.path.insert(0, os.path.join(os.path.dirname(__file__), "."))
    success = asyncio.run(test_avatar_realtime_sync())
    sys.exit(0 if success else 1)
