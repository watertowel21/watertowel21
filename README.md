# personal_watertowel21
Just.

---

## 모몽가 컬러 ASCII 애니메이션

영상 프레임을 Canvas로 읽어 108열의 컬러 ASCII 문자로 변환하는 정적 웹페이지입니다. 별도의 빌드나 패키지 설치가 필요하지 않습니다.

### 실행하기

프로젝트 폴더에서 다음 명령을 실행한 뒤 `http://localhost:8000/`을 엽니다.

```powershell
python -m http.server 8000
```

`file://`로 바로 열면 브라우저의 로컬 파일 보안 정책 때문에 영상 픽셀이나 소스코드를 읽지 못할 수 있습니다. 영상은 자동으로 반복됩니다. 소리 있는 자동 재생이 차단된 경우에는 표시되는 **소리 켜기**를 눌러 주세요. 기기의 절전 모드 등으로 무음 자동 재생까지 차단되면 같은 버튼으로 재생을 시작할 수 있습니다.

### 파일 구성

- `index.html`: 화면 구조와 상대경로 영상 소스
- `style.css`: 반응형 화면, 말풍선, 하트와 코드 스타일
- `script.js`: Canvas 프레임 변환, 재생 오류 처리, 실제 소스코드 표시
- `assets/dance.no-subtitles.webm`: VP8/Vorbis 호환 영상
- `assets/dance.no-subtitles.mp4`: H.264/AAC 대체 영상

WebM을 지원하지 않는 환경에서는 MP4를 사용합니다. 모바일에서 렌더링이 느리면 문자 해상도는 유지하면서 그리는 프레임 수를 조절합니다. 음악의 재생 속도는 바꾸지 않습니다. 기기의 동작 줄이기 설정이 켜져 있으면 하트와 코드의 자동 스크롤을 멈춥니다.

### GitHub Pages 배포

> 다음은 사용자가 공개를 결정한 후에 수행하는 단계입니다. 이 저장소는 공개 저장소이므로 푸시한 파일은 Pages를 켜지 않아도 GitHub에서 공개됩니다. Pages를 활성화하면 사이트도 공개됩니다.

1. GitHub 저장소에서 업로드할 파일과 내용을 확인합니다. `assets` 안의 두 영상 파일이 함께 올라갔는지도 확인합니다.
2. 저장소의 **Settings → Pages**를 엽니다.
3. **Build and deployment → Source**에서 **Deploy from a branch**를 선택합니다.
4. 브랜치 `main`과 폴더 `/(root)`를 선택하고 **Save**를 누릅니다.
5. **Actions** 또는 **Settings → Pages**에서 배포가 완료됐는지 확인합니다. 이 저장소를 그대로 사용하는 경우 주소는 `https://watertowel21.github.io/watertowel21/`입니다. 다른 저장소라면 `https://사용자명.github.io/저장소명/` 형식을 사용합니다.
6. PC와 실제 모바일 기기에서 페이지, 애니메이션, 소리 켜기와 반복 재생을 확인합니다. 이후 `main`에 푸시하는 변경 사항은 다시 배포됩니다.

상대경로를 사용하므로 저장소 이름이 포함된 하위 경로에서도 실행됩니다. 소리나 영상이 보이지 않으면 페이지를 새로고침하고 브라우저와 기기의 음소거 상태를 확인하세요.

공식 문서: [GitHub Pages 게시 소스 설정](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), [WebKit 비디오 자동 재생 정책](https://webkit.org/blog/6784/new-video-policies-for-ios/), [Chrome 자동 재생 정책](https://developer.chrome.com/blog/autoplay).
