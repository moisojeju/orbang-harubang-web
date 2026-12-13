# 말하는 하르방 (Netlify 웹판)

PC에서 실행하던 오르방 V2.5.3의 화면, OpenAI 실시간 음성(WebRTC), 인터넷 검색, 매장 FAQ를 Netlify Functions로 옮긴 버전입니다. Windows용 Python, Ollama, Whisper, Supertonic 설치본은 포함하지 않습니다. FAQ/텍스트 재생은 기기의 한국어 브라우저 음성에 의존합니다.

## Netlify 배포
1. GitHub에서 이 저장소를 연결합니다. Netlify는 `netlify.toml`로 빌드 설정을 읽습니다.
2. Netlify의 환경 변수 설정에서 **Functions 전용 비밀값** `OPENAI_API_KEY` 및 `ORBANG_ACCESS_CODE`를 추가합니다. 코드에는 적지 않습니다. 접속 암호는 예측하기 어려운 16자 이상으로 정하고 키와 다른 값으로 사용하세요.
3. 배포한 HTTPS 주소를 열고 접속 암호 입력 → 말하기 → 마이크 허용 순으로 시험합니다. 입력한 암호로 발급되는 6시간 쿠키는 HttpOnly/HTTPS 전용입니다. 잠금 없이 유료 API를 제공하지 않습니다. 검색과 대화는 OpenAI 사용량에 따라 과금될 수 있습니다. OpenAI 프로젝트의 모니터링 및 비용 한도를 별도로 설정하세요. 인스턴스별 호출 제한은 전역 지출 상한이 아닙니다.
4. 비밀번호 또는 키를 갱신하려면 Netlify 비밀값을 바꾸고 다시 배포합니다. 개인용 PC 버전은 바뀌지 않습니다.

OpenAI 권한: Realtime Request, Responses Write. 브라우저에 프로젝트 키가 전달되지 않습니다. Netlify에는 초기 WebRTC 연결과 검색 요청만 전달되고, 연결 후 실시간 음성은 브라우저와 OpenAI 간 처리됩니다. 앱에 검색 기록을 저장하지 않습니다. 실시간 세션에는 브라우저 UI에서 5분 안내 및 무음 종료를 둡니다.

### 음성 인식과 검색
- 호스팅 웹 앱은 접속 암호와 마이크 허용 후 OpenAI 실시간 한국어 자막을 사용합니다. 글자 검색과 음성 검색은 동일한 서버 경로와 출처 표시를 사용합니다. 글자로는 “웹 검색:”을 붙이면 매장 안내보다 검색이 우선합니다.
- Windows 원본 PC에서는 로컬 서버가 실행된 상태로 하단의 로컬 음성 인식 링크를 누르면 faster-whisper/CTranslate2 모델 stt_model_small을 사용합니다. 모델은 Netlify나 GitHub에 공개하지 않습니다.

글자 답변은 음성 대화와 같은 OpenAI Realtime 모델·선택 목소리·읽기 속도를 사용합니다. 수신 전용 WebRTC 연결이므로 글자 입력 시 마이크는 활성화되지 않습니다. 이 재생에도 OpenAI API 요금이 발생합니다. 연결 실패 시 다른 목소리로 바꾸지 않고 이유를 표시합니다.
