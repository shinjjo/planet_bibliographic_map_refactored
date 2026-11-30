# Planetary Bibliographic Map

행성(화성·수성·달·금성) 표면 지명(feature)을 **폴리곤 지도**로 시각화하고, 각 지명과 연관된 **논문·인용 통계(geo-bibliometrics)**를 함께 탐색하는 웹 애플리케이션.

**🔗 Live:** https://planet-bibliographic-map-refactored-khaki.vercel.app

2018년 석사논문(*Web-mapping and Geo-bibliometrics of Features on Planetary Objects*, Jacobs University Bremen)의 레거시 스택(정적 HTML + GeoServer)을 **Next.js + Postgres/PostGIS**로 리팩터링하고, 데이터를 2025년 기준으로 재수집해 클라우드에 배포한 프로젝트입니다.

---

## Before / After 아키텍처

### Before (레거시, 2018)
```
정적 HTML (jQuery 1.11 · Bootstrap 4 · OpenLayers v4 · DataTables · ECharts)
        │  WFS GetFeature (하드코딩 IP, HTTP)
        ▼
   GeoServer  ──  PostGIS
```
- 브라우저가 천체별 GeoJSON을 **통째로** 로드 (최대 ~21MB)
- 하드코딩된 서버 IP / HTTP (mixed-content), GeoServer 운영 부담
- 4개 HTML 페이지 복붙 중복

### After (리팩터링, 2025)
```
USGS/IAU gazetteer (폴리곤 스크래핑) ─┐
NASA ADS API (서지/인용)             ─┤→  TS seed scripts
                                      ▼
                              Supabase (Postgres + PostGIS, Tokyo)
                                      │  bbox 공간질의 (geom && ST_MakeEnvelope · ST_AsGeoJSON)
                                      ▼
                   Next.js 16 App Router  ·  Route Handlers (/api/[planet]/…)
                                      │
                   OpenLayers 10 (버블 + 폴리곤 하이브리드) · React 컴포넌트
                                      ▼
                                 Vercel (HTTPS)
```
- GeoServer 제거 → **API Route가 PostGIS를 직접 질의**
- 뷰포트 bbox 공간질의로 **필요한 영역만** 전송
- 단일 `[planet]` 동적 라우트로 4개 천체 통합

---

## 성능 서사 — 16MB → 수십 KB

핵심은 **"화면에 안 보이는 데이터는 서버에서 미리 버린다"**.

| 뷰 | Before | After | 기법 |
|---|---|---|---|
| Mars 전체(줌아웃) | 11.9 MB | **716 KB** | 좌표 정밀도 9→5자리 + 줌 적응형 `ST_SimplifyPreserveTopology` |
| Moon 전체(줌아웃) | ~127 MB | **중심점 버블 ~1.7 MB** | 폴리곤 대신 centroid 버블(논문수=크기·색), 폴리곤은 줌인 시 bbox 로드 |
| 지명 클릭 | 전체 중 탐색 | 해당 feature만 | `WHERE feature_id = ?` + 연도별 통계 피벗 |

- **줌 적응형 단순화**: tolerance ≈ 뷰포트폭/1200 (한 픽셀). 줌아웃=거침(가벼움), 줌인=원본 디테일.
- **버블+폴리곤 하이브리드**: 개요는 버블(난잡함 제거), 상세는 실제 폴리곤 윤곽. 줌 5에서 자동 교대.
- **코로플레스**: 논문 수 구간별 색(0건=흐림 → 151+=진빨강)으로 "연구 뜨거운 곳"을 한눈에.

---

## 데이터

| 데이터 | 소스 | 규모 |
|---|---|---|
| Features (지명 폴리곤/선/점) | USGS/IAU Gazetteer of Planetary Nomenclature | **13,739** (Mars 2,054 · Mercury 613 · Moon 9,087 · Venus 1,985) |
| Bibliometrics (연도별 통계) | NASA ADS API | **34,978** rows (long 정규화) |
| Publications (개별 논문) | NASA ADS API | **38,025** |

- 폴리곤 윤곽은 gazetteer bulk(중심점)엔 없어, 개별 feature 페이지의 **MULTIPOLYGON WKT를 스크래핑**해 재구성 (좌표는 −180~180 정규화).
- 공간 데이터는 PostGIS `geometry(Geometry, 4326)` + GiST 인덱스로 저장.

---

## 기술 스택

- **Frontend**: Next.js 16 (App Router, TypeScript), OpenLayers 10, Tailwind CSS
- **Backend**: Next.js Route Handlers, `postgres` (postgres-js), PostGIS 공간질의(raw SQL)
- **DB**: Supabase (Postgres + PostGIS)
- **배포**: Vercel

### 설계 결정 요약
- **OpenLayers 선택**: 행성은 비지구 좌표계라 임의 투영(EPSG:4326)이 1급인 OpenLayers가 적합 (MapLibre는 Web Mercator 가정이 강함).
- **PostGIS bbox 질의**: 대용량 폴리곤을 전량 전송하지 않고 `geom && ST_MakeEnvelope(...)`로 뷰포트만.
- **stats long 정규화**: `(feature_id, period, metric, value)` — 레거시 wide 스키마의 컬럼명 오타/확장성 문제 해소.
- **서버리스 친화 연결**: Transaction pooler + `prepare:false` + TLS.

---

## API

| Route | 설명 |
|---|---|
| `GET /api/[planet]/features?bbox=minLon,minLat,maxLon,maxLat` | 뷰포트 내 폴리곤 (GeoJSON, 줌 적응형 단순화) |
| `GET /api/[planet]/centroids` | 버블용 중심점 + 논문 수 |
| `GET /api/[planet]/features/[id]/stats` | 연도별 논문/인용 피벗 |
| `GET /api/[planet]/features/[id]/papers` | 논문 목록 (인용 내림차순) |
| `GET /api/[planet]/search?q=` | 지명 검색 (+ 논문 수) |

---

## 로컬 개발

```bash
npm install

# 1) 로컬 DB: Supabase CLI(로컬 스택) 또는 Docker PostGIS
#    .env 에 DATABASE_URL 설정
echo 'DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"' > .env

# 2) 스키마 + 시드는 ../scripts 참고 (apply-schema / seed-features / seed-bibliometrics)

# 3) 개발 서버
npm run dev   # http://localhost:3000
```

환경변수: `DATABASE_URL` (Postgres 연결 문자열). 비로컬이면 자동으로 TLS(`require`)를 사용합니다.

---

## 데이터 출처 / 감사

- IAU Working Group for Planetary System Nomenclature · USGS Astrogeology (Gazetteer of Planetary Nomenclature)
- NASA Astrophysics Data System (ADS)
- 베이스맵: USGS Astrogeology · OpenPlanetary

> 서지 데이터는 ADS 질의 기준 스냅샷이며, 공통 지명(common-name) 모호성 한계가 일부 존재합니다.
