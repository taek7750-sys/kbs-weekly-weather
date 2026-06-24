# 기상청 주간 날씨 웹앱

기상청 단기예보 API를 이용해 서울 주간 날씨를 KBS 방송 스타일 카드로 보여주고,  
Remotion으로 등장 애니메이션을 MP4 / GIF로 내보낼 수 있는 프로젝트.

![날씨 애니메이션](weather.gif)

---

## 구성

| 경로 | 역할 |
|---|---|
| `server.js` | Express 프록시 서버 (KMA API 키 보호, 격자 좌표 변환) |
| `public/index.html` | 메인 SPA (카드 UI + CSS 애니메이션 + WebCodecs MP4 내보내기) |
| `weather-remotion/` | Remotion 프로젝트 (React 기반 영상 렌더링) |

---

## 실행 방법

### 1. 웹 앱 서버

```bash
npm install
npm start          # http://localhost:3000
```

### 2. Remotion 스튜디오 (영상 편집 / 미리보기)

```bash
cd weather-remotion
npm install
npm start          # http://localhost:3002
```

### 3. GIF / MP4 렌더링 (CLI)

```bash
# 기상청 서버를 켠 상태에서
cd weather-remotion

# GIF (640×360, 4초)
npx remotion render src/index.ts WeatherAnimation \
  --codec gif --every-nth-frame 2 --frames 0-120 --scale 0.5 \
  --output out/weather.gif

# MP4 (1280×720, 6초)
npm run render
```

---

## 기능

- **7일 예보 카드** — 오늘부터 7일, 날씨 아이콘 · 최고/최저 기온 · 기온 막대
- **등장 애니메이션** — 카드가 순서대로 spring 물리 애니메이션으로 등장
- **월 표시** — 헤더에 `6월` / `6~7월` 자동 표기
- **추정 데이터** — API 범위(보통 3~4일) 이후는 점선 테두리로 구분
- **MP4 내보내기** — WebCodecs(브라우저) 또는 Remotion(CLI) 두 가지 방법
- **위치 변경** — 위도·경도 파라미터로 서울 외 지역도 조회 가능

---

## 데이터

- **API**: [공공데이터포털 기상청 단기예보 조회서비스](https://www.data.go.kr/data/15084084/openapi.do) (`getVilageFcst`)
- **좌표 변환**: Lambert Conformal Conic 투영 (위·경도 → KMA 5km 격자)
- **기본 위치**: 서울 (37.5665°N, 126.978°E)

---

## 기술 스택

`Node.js` · `Express` · `Remotion` · `React` · `WebCodecs` · `Canvas 2D`
