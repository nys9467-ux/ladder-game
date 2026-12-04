# 🪜 두근두근 사다리타기 게임 (Python + Flask + Vercel)

Python과 Flask로 제작된 웹 기반 사다리타기 게임입니다.  
VS Code에서 바로 실행할 수 있으며, GitHub에 업로드하여 Vercel로 즉시 배포할 수 있도록 구성되어 있습니다.

## 📁 프로젝트 구조

```text
qwer/
├── app.py                         # Flask 메인 서버 및 API (로컬 실행용)
├── api/
│   └── index.py                   # Vercel Python Serverless 엔트리포인트
├── ladder_engine.py               # 사다리 가로선 생성 및 경로 계산 Python 모듈
├── generate_fanfare_wav.py        # 팡파레 음원(fanfare.wav) 생성 스크립트
├── requirements.txt               # 필요 패키지 목록 (Flask)
├── vercel.json                    # Vercel 배포 라우팅 및 템플릿 번들 설정
├── .gitignore                     # Git 제외 목록 (.venv 등 제외)
├── .vscode/
│   ├── launch.json                # VS Code F5 실행/디버그 설정
│   └── settings.json              # 프로젝트 가상환경(.venv) 자동 지정
├── templates/
│   └── index.html                 # 메인 화면 및 최종 결정 팡파레 팝업창
└── public/
    └── static/                    # Vercel Edge CDN & 로컬 Flask 공용 정적 자산
        ├── css/style.css          # UI 및 팡파레 팝업 애니메이션 스타일
        ├── js/game.js             # 사다리 캔버스, 이동 애니메이션, 음향, 폭죽 엔진
        ├── images/fanfare.svg     # 팡파레 축하 일러스트 이미지
        └── audio/fanfare.wav      # 팡파레 음원 파일
```

## 🚀 VS Code에서 로컬 실행하는 방법

1. VS Code에서 `C:\Users\user\Desktop\qwer` 폴더를 엽니다 (`파일 > 폴더 열기`).
2. 키보드 **`F5`** 를 누르고 **`Flask: 사다리타기 게임 실행`** 을 선택합니다.
3. 브라우저에서 `http://127.0.0.1:5000` 으로 접속합니다.

## ☁️ GitHub 업로드 및 Vercel 배포 방법

### 1) GitHub에 업로드
```powershell
cd C:\Users\user\Desktop\qwer
git init
git add .
git commit -m "Initial commit: Flask 사다리타기 게임"
gh auth login
gh repo create ladder-game --public --source=. --remote=origin --push
```

### 2) Vercel로 배포 (가장 간단한 방법: GitHub 연동)
1. [https://vercel.com](https://vercel.com) 에 GitHub 계정으로 로그인합니다.
2. **Add New... → Project** 클릭 후 방금 올린 `ladder-game` 저장소를 **Import** 합니다.
3. 별도 설정 변경 없이 **Deploy** 버튼을 누르면 `vercel.json`과 `api/index.py`를 자동 인식해 배포됩니다!

*(또는 터미널에서 `npx vercel --prod` 로 직접 배포할 수도 있습니다.)*
