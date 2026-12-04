"""사다리타기 게임 Flask 웹 애플리케이션."""

from __future__ import annotations

from pathlib import Path

from flask import Flask, jsonify, render_template, request

from generate_fanfare_wav import generate_fanfare_wav
from ladder_engine import MAX_PLAYERS, MIN_PLAYERS, build_ladder_game

BASE_DIR = Path(__file__).resolve().parent
FANFARE_WAV_PATH = BASE_DIR / "public" / "static" / "audio" / "fanfare.wav"

app = Flask(
    __name__,
    template_folder=str(BASE_DIR / "templates"),
    static_folder=str(BASE_DIR / "public" / "static"),
    static_url_path="/static",
)
app.config["JSON_AS_ASCII"] = False


def ensure_audio_assets() -> None:
    """팡파레 음원 파일이 없으면 자동으로 생성합니다 (읽기 전용 서버리스 환경 안전 처리)."""
    if not FANFARE_WAV_PATH.exists():
        try:
            generate_fanfare_wav(FANFARE_WAV_PATH)
        except OSError:
            # Vercel 등 읽기 전용 파일시스템에서는 프론트엔드 Web Audio API 폴백으로 재생됩니다.
            pass


@app.route("/")
def index():
    """사다리타기 메인 페이지를 렌더링합니다."""
    ensure_audio_assets()
    return render_template(
        "index.html",
        min_players=MIN_PLAYERS,
        max_players=MAX_PLAYERS,
    )


@app.route("/api/generate", methods=["POST"])
def api_generate_ladder():
    """참여자 목록과 결과 목록을 받아 사다리 게임 데이터를 JSON으로 반환합니다."""
    payload = request.get_json(silent=True) or {}
    participants = payload.get("participants", [])
    results = payload.get("results", [])

    if not isinstance(participants, list) or not isinstance(results, list):
        return jsonify({"error": "참여자와 결과 데이터 형식이 올바르지 않습니다."}), 400

    try:
        game_data = build_ladder_game(participants=participants, results=results)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400

    return jsonify(game_data)


@app.route("/health")
def health():
    """서버 상태 확인용 엔드포인트."""
    return jsonify({"status": "ok"})


if __name__ == "__main__":
    ensure_audio_assets()
    print("🎉 사다리타기 게임 서버가 시작되었습니다: http://127.0.0.1:5000")
    app.run(host="127.0.0.1", port=5000, debug=True)
