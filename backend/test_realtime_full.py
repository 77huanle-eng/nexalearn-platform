import asyncio
import json
import time
from datetime import datetime, timezone
import websockets
import httpx
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.user import User
from app.models.platform_sync import StudyRoom, StudyRoomMessage, StudyRoomParticipant, Notification
from app.core.security import create_access_token

BACKEND_HTTP = "http://127.0.0.1:8000"
BACKEND_WS = "ws://127.0.0.1:8000"

results = {
    "ws_global_connected": False,
    "ws_ping_pong": False,
    "ws_subscribe": False,
    "ws_user_emit_received": False,
    "ws_user_emit_latency_ms": None,
    "ws_topic_emit_received": False,
    "sse_connected": False,
    "sse_emit_received": False,
    "room_ws_connected": False,
    "room_chat_broadcast": False,
    "room_playback_broadcast": False,
    "notification_realtime_push": False,
}

async def run_ws_global_test(token: str, user_id: int):
    headers = {"Authorization": f"Bearer {token}"}
    url = f"{BACKEND_WS}/ws/v1/events?token={token}&topics=catalog,forum"
    print(f"\n--- [1] Testing Global WebSocket Event Hub: {url} ---")
    async with websockets.connect(url, origin="http://localhost:5173") as ws:
        # Step 1: Wait for CONNECTED envelope
        raw = await asyncio.wait_for(ws.recv(), timeout=5.0)
        data = json.loads(raw)
        print(f"  -> Received initial message: {data.get('type')}, data={data.get('data')}")
        if data.get("type") == "CONNECTED" and data.get("data", {}).get("user_id") == user_id:
            results["ws_global_connected"] = True
            print("  [PASS] WebSocket CONNECTED handshake validated.")

        # Step 2: Send PING, expect PONG
        t0 = time.perf_counter()
        await ws.send("ping")
        raw_pong = await asyncio.wait_for(ws.recv(), timeout=3.0)
        pong_data = json.loads(raw_pong)
        pong_ms = (time.perf_counter() - t0) * 1000
        print(f"  -> PING response in {pong_ms:.2f}ms: {pong_data}")
        if pong_data.get("type") == "PONG":
            results["ws_ping_pong"] = True
            print("  [PASS] Ping/Pong loop validated.")

        # Step 3: Subscribe to topic 'forum'
        await ws.send(json.dumps({"type": "SUBSCRIBE", "topic": "forum"}))
        raw_sub = await asyncio.wait_for(ws.recv(), timeout=3.0)
        sub_data = json.loads(raw_sub)
        print(f"  -> SUBSCRIBE response: {sub_data}")
        if sub_data.get("type") == "SUBSCRIBED":
            results["ws_subscribe"] = True
            print("  [PASS] Dynamic topic subscription validated.")

        # Step 4: Trigger real HTTP call on running server to broadcast to user via /api/v1/events/publish
        async with httpx.AsyncClient() as client:
            t_emit = time.perf_counter()
            resp = await client.post(
                f"{BACKEND_HTTP}/api/v1/events/publish",
                json={
                    "event_type": "TEST_USER_SYNC",
                    "user_id": user_id,
                    "payload": {"status": "ok", "ping": "pong"}
                },
                headers=headers
            )
            assert resp.status_code == 200, f"Failed publish call: {resp.text}"
            print(f"  -> Triggered HTTP POST /api/v1/events/publish (user): {resp.json()}")

        # Receive real-time envelope over WebSocket
        raw_evt = await asyncio.wait_for(ws.recv(), timeout=5.0)
        evt_data = json.loads(raw_evt)
        latency_ms = (time.perf_counter() - t_emit) * 1000
        print(f"  -> Received user event in {latency_ms:.2f}ms: type={evt_data.get('type')}, data={evt_data.get('data')}")
        if evt_data.get("type") == "TEST_USER_SYNC":
            results["ws_user_emit_received"] = True
            results["ws_user_emit_latency_ms"] = round(latency_ms, 2)
            print(f"  [PASS] Live User Event (TEST_USER_SYNC) received in {latency_ms:.2f}ms.")

        # Step 5: Trigger real HTTP call to broadcast topic 'forum' via /api/v1/events/publish
        async with httpx.AsyncClient() as client:
            t_topic = time.perf_counter()
            resp_topic = await client.post(
                f"{BACKEND_HTTP}/api/v1/events/publish",
                json={
                    "event_type": "FORUM_UPDATED",
                    "topic": "forum",
                    "payload": {"action": "thread_created", "thread_id": 999}
                },
                headers=headers
            )
            assert resp_topic.status_code == 200
            print(f"  -> Triggered HTTP POST /api/v1/events/publish (topic): {resp_topic.json()}")

        raw_topic_evt = await asyncio.wait_for(ws.recv(), timeout=5.0)
        topic_data = json.loads(raw_topic_evt)
        top_latency_ms = (time.perf_counter() - t_topic) * 1000
        print(f"  -> Received topic event in {top_latency_ms:.2f}ms: type={topic_data.get('type')}")
        if topic_data.get("type") == "FORUM_UPDATED":
            results["ws_topic_emit_received"] = True
            print(f"  [PASS] Live Topic Event (FORUM_UPDATED) broadcast received in {top_latency_ms:.2f}ms.")

        # Step 6: Test real-time notification push via /api/v1/events/notify
        async with httpx.AsyncClient() as client:
            t_notif = time.perf_counter()
            resp_notif = await client.post(
                f"{BACKEND_HTTP}/api/v1/events/notify",
                json={
                    "user_id": user_id,
                    "title": "Real-Time Push Notification Test",
                    "message": "Testing sub-second notification push",
                    "notif_type": "TEST_REALTIME",
                    "event_type": "NOTIFICATION_RECEIVED"
                },
                headers=headers
            )
            assert resp_notif.status_code == 200
            created_notif_id = resp_notif.json().get("notification_id")
            print(f"  -> Triggered HTTP POST /api/v1/events/notify: id={created_notif_id}")

        raw_notif_evt = await asyncio.wait_for(ws.recv(), timeout=5.0)
        notif_data = json.loads(raw_notif_evt)
        notif_latency_ms = (time.perf_counter() - t_notif) * 1000
        print(f"  -> Received notification event in {notif_latency_ms:.2f}ms: type={notif_data.get('type')}")
        if notif_data.get("type") == "NOTIFICATION" and notif_data.get("data", {}).get("title") == "Real-Time Push Notification Test":
            results["notification_realtime_push"] = True
            print(f"  [PASS] Live Notification push event received in {notif_latency_ms:.2f}ms.")

        # Clean up test notification from DB
        if created_notif_id:
            db = SessionLocal()
            try:
                db.query(Notification).filter(Notification.id == created_notif_id).delete()
                db.commit()
            finally:
                db.close()


async def run_sse_test(token: str, user_id: int):
    headers = {"Authorization": f"Bearer {token}"}
    url = f"{BACKEND_HTTP}/api/v1/events/stream?token={token}&topics=catalog"
    print(f"\n--- [2] Testing Server-Sent Events (SSE) Stream: {url} ---")
    async with httpx.AsyncClient(timeout=10.0) as client:
        async with client.stream("GET", url) as response:
            assert response.status_code == 200, f"SSE failed with {response.status_code}"
            print("  -> SSE connection opened (HTTP 200 OK, media_type=text/event-stream)")

            # In background, trigger an HTTP update after 0.5s so SSE receives it
            async def trigger_event():
                await asyncio.sleep(0.5)
                async with httpx.AsyncClient() as c:
                    await c.post(
                        f"{BACKEND_HTTP}/api/v1/events/publish",
                        json={
                            "event_type": "SSE_LIVE_PING",
                            "user_id": user_id,
                            "payload": {"sse_ok": True}
                        },
                        headers=headers
                    )

            trigger_task = asyncio.create_task(trigger_event())

            line_count = 0
            async for line in response.aiter_lines():
                line = line.strip()
                if not line:
                    continue
                print(f"  [SSE Line] {line}")
                if "CONNECTED" in line:
                    results["sse_connected"] = True
                    print("  [PASS] SSE CONNECTED event received.")
                if "SSE_LIVE_PING" in line:
                    results["sse_emit_received"] = True
                    print("  [PASS] SSE live event delivery (SSE_LIVE_PING) received.")
                    break
                line_count += 1
                if line_count > 15:
                    break

            await trigger_task


async def run_room_ws_test(token: str, user_id: int, user_name: str):
    # Setup or retrieve a study room in DB
    db = SessionLocal()
    room_code = "RTTEST01"
    try:
        room = db.query(StudyRoom).filter(StudyRoom.room_code == room_code).first()
        if not room:
            room = StudyRoom(
                room_code=room_code,
                title="Realtime E2E Test Room",
                host_user_id=user_id,
                host_name=user_name,
                course_id=14,
                is_active=True,
                playback_state="paused",
                playback_time=0.0
            )
            db.add(room)
            db.commit()
            db.refresh(room)
        room_db_id = room.id
    finally:
        db.close()

    url = f"{BACKEND_WS}/ws/v1/rooms/{room_code}?token={token}"
    print(f"\n--- [3] Testing Study Room Realtime WebSocket: {url} ---")
    async with websockets.connect(url, origin="http://localhost:5173") as ws:
        # Step 1: Wait for ROOM_STATE
        raw_state = await asyncio.wait_for(ws.recv(), timeout=5.0)
        state_data = json.loads(raw_state)
        print(f"  -> Received ROOM_STATE: room_code={state_data.get('data', {}).get('room', {}).get('room_code')}")
        if state_data.get("type") == "ROOM_STATE":
            results["room_ws_connected"] = True
            print("  [PASS] Study Room WebSocket connected & received ROOM_STATE.")

        # Step 2: Receive ROOM_PRESENCE (join)
        raw_presence = await asyncio.wait_for(ws.recv(), timeout=5.0)
        presence_data = json.loads(raw_presence)
        print(f"  -> Received ROOM_PRESENCE: action={presence_data.get('data', {}).get('action')}, user={presence_data.get('data', {}).get('full_name')}")

        # Step 3: Send CHAT message
        t_chat = time.perf_counter()
        await ws.send(json.dumps({"type": "CHAT", "message": "Automated Real-Time Sync Message"}))
        raw_chat = await asyncio.wait_for(ws.recv(), timeout=5.0)
        chat_data = json.loads(raw_chat)
        chat_ms = (time.perf_counter() - t_chat) * 1000
        print(f"  -> Received ROOM_CHAT in {chat_ms:.2f}ms: msg='{chat_data.get('data', {}).get('message')}'")
        if chat_data.get("type") == "ROOM_CHAT" and "Automated Real-Time Sync Message" in chat_data.get("data", {}).get("message", ""):
            results["room_chat_broadcast"] = True
            print(f"  [PASS] Study Room Chat broadcast validated (latency: {chat_ms:.2f}ms).")

        # Step 4: Send PLAYBACK action
        t_play = time.perf_counter()
        await ws.send(json.dumps({"type": "PLAYBACK", "action": "play", "time": 128.5}))
        raw_play = await asyncio.wait_for(ws.recv(), timeout=5.0)
        play_data = json.loads(raw_play)
        play_ms = (time.perf_counter() - t_play) * 1000
        print(f"  -> Received ROOM_PLAYBACK in {play_ms:.2f}ms: action={play_data.get('data', {}).get('action')}, time={play_data.get('data', {}).get('playback_time')}")
        if play_data.get("type") == "ROOM_PLAYBACK" and play_data.get("data", {}).get("action") == "play":
            results["room_playback_broadcast"] = True
            print(f"  [PASS] Study Room Playback sync broadcast validated (latency: {play_ms:.2f}ms).")

    # Cleanup test room
    db = SessionLocal()
    try:
        db.query(StudyRoomMessage).filter(StudyRoomMessage.room_id == room_db_id).delete()
        db.query(StudyRoomParticipant).filter(StudyRoomParticipant.room_id == room_db_id).delete()
        db.query(StudyRoom).filter(StudyRoom.id == room_db_id).delete()
        db.commit()
    finally:
        db.close()


async def main():
    print("=" * 60)
    print(" NEXALEARN FULL REAL-TIME SUBSYSTEM VERIFICATION")
    print("=" * 60)

    # 1. Get user 16 token
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == 16).first()
        assert user, "User 16 not found in DB"
        role_val = user.role.value if hasattr(user.role, "value") else str(user.role)
        token = create_access_token(data={"sub": str(user.id), "role": role_val})
        user_id = user.id
        user_name = user.full_name
        print(f"Loaded User: id={user_id}, name='{user_name}', role={role_val}")
    finally:
        db.close()

    # 2. Run Global WS test
    await run_ws_global_test(token, user_id)

    # 3. Run SSE test
    await run_sse_test(token, user_id)

    # 4. Run Study Room WS test
    await run_room_ws_test(token, user_id, user_name)

    print("\n" + "=" * 60)
    print(" FINAL REAL-TIME CAPABILITIES TEST REPORT")
    print("=" * 60)
    all_passed = True
    for key, val in results.items():
        status_str = "PASS" if val else "FAIL"
        if not val:
            all_passed = False
        print(f"  - {key:<35}: {status_str} ({val})")

    print("=" * 60)
    if all_passed:
        print(">>> RESULT: ALL 10 REAL-TIME CAPABILITIES FUNCTIONING AT 100% SUCCESS <<<")
    else:
        print(">>> RESULT: SOME REAL-TIME CAPABILITIES FAILED <<<")
    print("=" * 60)

if __name__ == "__main__":
    asyncio.run(main())
