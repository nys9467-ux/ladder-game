"""사다리타기 게임 핵심 로직 모듈 (Ghost Leg / Amidakuji Algorithm)."""

from __future__ import annotations

import random
from typing import Any


MIN_PLAYERS = 2
MAX_PLAYERS = 12
DEFAULT_LEVELS = 14


def generate_rungs(num_players: int, levels: int = DEFAULT_LEVELS) -> list[dict[str, int]]:
    """유효한 사다리 가로선(발판)을 무작위로 생성합니다.

    규칙:
    - 같은 높이(level)에서는 인접한 두 칸(col, col+1)에 가로선이 동시에 존재할 수 없음.
    - 모든 세로선 간격(col)에 최소 2개 이상의 가로선이 배치되도록 보장.
    """
    if num_players < MIN_PLAYERS or num_players > MAX_PLAYERS:
        raise ValueError(f"참여자 수는 {MIN_PLAYERS}명 이상 {MAX_PLAYERS}명 이하여야 합니다.")

    # grid[level][col] = True 이면 level 높이에서 col <-> col+1 사이에 가로선 존재
    grid: list[list[bool]] = [[False] * (num_players - 1) for _ in range(levels)]

    # 1단계: 무작위 가로선 배치 (인접 충돌 방지)
    for level in range(levels):
        col = 0
        while col < num_players - 1:
            if random.random() < 0.42:
                grid[level][col] = True
                col += 2  # 바로 옆 칸은 건너뛰어 인접 가로선 방지
            else:
                col += 1

    # 2단계: 각 간격마다 최소 2개의 가로선을 보장하여 재미와 무작위성 확보
    for col in range(num_players - 1):
        count = sum(1 for level in range(levels) if grid[level][col])
        attempts = 0
        while count < 2 and attempts < 50:
            attempts += 1
            level = random.randrange(levels)
            left_conflict = col > 0 and grid[level][col - 1]
            right_conflict = col < num_players - 2 and grid[level][col + 1]
            if not grid[level][col] and not left_conflict and not right_conflict:
                grid[level][col] = True
                count += 1

    rungs: list[dict[str, int]] = []
    for level in range(levels):
        for col in range(num_players - 1):
            if grid[level][col]:
                rungs.append({"col": col, "level": level})
    return rungs


def trace_path(
    start_col: int,
    rungs: list[dict[str, int]],
    levels: int = DEFAULT_LEVELS,
) -> tuple[int, list[dict[str, float]]]:
    """특정 시작 열에서 출발했을 때의 경로 좌표와 최종 도착 열을 계산합니다.

    경로 좌표 형식:
    - col: 세로선 인덱스 (0 ~ num_players - 1)
    - y: 정규화 높이 (0.0 = 최상단, 1.0 = 최하단)
    """
    rung_map: dict[tuple[int, int], int] = {}
    for rung in rungs:
        c = rung["col"]
        lv = rung["level"]
        rung_map[(lv, c)] = c + 1
        rung_map[(lv, c + 1)] = c

    current_col = start_col
    # 상단(y=0.0)에서 출발
    path: list[dict[str, float]] = [{"col": float(current_col), "y": 0.0}]

    for level in range(levels):
        y_pos = (level + 1) / (levels + 1)
        if (level, current_col) in rung_map:
            # 가로선 높이까지 수직 하강
            path.append({"col": float(current_col), "y": round(y_pos, 5)})
            # 가로선 따라 수평 이동
            current_col = rung_map[(level, current_col)]
            path.append({"col": float(current_col), "y": round(y_pos, 5)})

    # 최하단(y=1.0) 도착
    path.append({"col": float(current_col), "y": 1.0})
    return current_col, path


def build_ladder_game(
    participants: list[str],
    results: list[str],
    levels: int = DEFAULT_LEVELS,
) -> dict[str, Any]:
    """전체 사다리 게임 데이터를 생성하고 모든 참여자의 경로와 결과를 계산합니다."""
    num_players = len(participants)
    if num_players < MIN_PLAYERS or num_players > MAX_PLAYERS:
        raise ValueError(f"참여자 인원수는 {MIN_PLAYERS}~{MAX_PLAYERS}명 사이여야 합니다.")

    clean_participants = [
        name.strip() if name and name.strip() else f"참가자 {i + 1}"
        for i, name in enumerate(participants)
    ]

    clean_results: list[str] = []
    for i in range(num_players):
        raw = results[i] if i < len(results) else ""
        if raw and raw.strip():
            clean_results.append(raw.strip())
        else:
            clean_results.append("당첨! 🎉" if i == 0 else f"결과 {i + 1}")

    rungs = generate_rungs(num_players, levels=levels)

    # 참여자별 고유 색상 팔레트
    palette = [
        "#FF4D6D",
        "#3A86FF",
        "#FF9F1C",
        "#2EC4B6",
        "#8338EC",
        "#FB5607",
        "#06D6A0",
        "#E63946",
        "#118AB2",
        "#F15BB5",
        "#00BBF9",
        "#9B5DE5",
    ]

    outcomes: list[dict[str, Any]] = []
    for idx, player_name in enumerate(clean_participants):
        end_col, path = trace_path(idx, rungs, levels=levels)
        outcomes.append(
            {
                "playerIndex": idx,
                "playerName": player_name,
                "resultIndex": end_col,
                "resultText": clean_results[end_col],
                "color": palette[idx % len(palette)],
                "path": path,
            }
        )

    return {
        "numPlayers": num_players,
        "levels": levels,
        "participants": clean_participants,
        "results": clean_results,
        "rungs": rungs,
        "outcomes": outcomes,
    }
