# GitHub Pages 배포 가이드 (`jonhyunyoung-sys/tgesmytest1`)

배포 대상 저장소: `https://github.com/jonhyunyoung-sys/tgesmytest1`  
배포 완료 후 접속 주소:
- **학생 응시용**: `https://jonhyunyoung-sys.github.io/tgesmytest1/`
- **교사 대시보드**: `https://jonhyunyoung-sys.github.io/tgesmytest1/#teacher`

---

## 사전 확인 (공개 저장소 보안)
- `.gitignore`에 의해 `.env.local`, 학생 명단(`data/students.csv`), 대용량 원본 문서(`.pdf`, `.pptx`, `.hwpx`)는 자동으로 제외됩니다.
- OpenAI API 키와 교사 비밀번호는 코드에 넣지 않고, 배포된 교사 대시보드(`#teacher`) → **연동 설정**에서 선생님 브라우저에만 저장해 사용합니다.

---

## 방법 1: Git으로 푸시하여 GitHub Actions 자동 배포 (권장)

> 현재 PC에 `git`이 설치되어 있지 않다면 [Git for Windows](https://git-scm.com/download/win)를 먼저 설치해 주세요.

1. `C:\Users\USER\science-5-2-exam` 폴더에서 터미널을 열고 아래 명령을 실행합니다:
   ```bash
   git init -b main
   git add .
   git commit -m "Initial setup: 5-2 science exam webapp"
   git remote add origin https://github.com/jonhyunyoung-sys/tgesmytest1.git
   git push -u origin main
   ```
2. GitHub 저장소(`tgesmytest1`) → **Settings** → **Pages** 이동:
   - **Source**를 **`GitHub Actions`**로 선택합니다.
3. (선택) Google Apps Script 웹 앱 URL을 학생 기기에서 따로 입력하지 않도록 고정하려면:
   - GitHub 저장소 → **Settings** → **Secrets and variables** → **Actions** → **Variables** 탭
   - `New repository variable` 클릭 → 이름: `VITE_GOOGLE_SCRIPT_URL`, 값: 발급받은 Apps Script 웹 앱 URL 입력
   - 이후 **Actions** 탭 → `Deploy Science 5-2 Exam WebApp to GitHub Pages` → **Run workflow** 실행

---

## 방법 2: Git 없이 바로 배포 (빌드 결과물 업로드)

Git을 설치하지 않고 바로 테스트 배포하고 싶다면:
1. 로컬에서 빌드 실행 (이미 `dist/` 폴더에 생성되어 있습니다):
   ```powershell
   npm.cmd run build
   ```
2. `https://github.com/jonhyunyoung-sys/tgesmytest1`에서 **uploading an existing file** 클릭 후 `dist/` 폴더 **안의 내용물**(`index.html`, `.nojekyll`, `assets/` 폴더)을 업로드하고 커밋합니다.
3. 저장소 **Settings** → **Pages** → **Source**: `Deploy from a branch`, **Branch**: `main` / `/ (root)` 선택 후 저장합니다.
4. 약 1~2분 뒤 `https://jonhyunyoung-sys.github.io/tgesmytest1/`에서 바로 접속할 수 있습니다.
