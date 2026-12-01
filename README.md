# 자기소개 웹앱 (portfolio)

충남대학교 클라우드 데이터베이스 수업의 자기소개 웹앱 프로젝트이다.
원페이지 정적 사이트를 Amazon S3에 올리고 CloudFront(OAC)로 배포한다.
방명록은 AWS AppSync(GraphQL, API 키 인증)를 거쳐 DynamoDB에 저장한다.

사이트 주소: https://d3b09ii6vr1zn8.cloudfront.net

## 화면 구성

| ID | 섹션 | 내용 |
|----|------|------|
| S01 | 홈 | 이름, 한 줄 소개, 프로젝트 보기 버튼 |
| S02 | 소개 | 자기소개, 경험, 기술 스택 |
| S03 | 프로젝트 | `data/projects.json`을 읽어 카드와 상세 창 표시 |
| S04 | 연락처 | 이메일(메일 보내기, 주소 복사), GitHub |
| S05 | 방명록 | 글 남기기, 최신순 10개씩 목록과 더 보기 (AppSync + DynamoDB) |

## 폴더 구조

```
index.html          원페이지 마크업
css/style.css       스타일
js/app.js           프로젝트 카드, 상세 창, 이메일 복사, 방명록(AppSync 호출)
data/projects.json  프로젝트 데이터
scripts/deploy.ps1  S3 업로드와 CloudFront 캐시 무효화
infra/appsync/      GraphQL 스키마와 JS 리졸버 (S3에는 올리지 않음)
infra/iam/          AppSync 서비스 역할의 신뢰 정책과 권한 정책
```

## 아키텍처

```
방문자 ──HTTPS──> CloudFront ──OAC──> S3 (퍼블릭 액세스 차단)
        └──HTTPS(x-api-key)──> AppSync ──서비스 역할──> DynamoDB Guestbook
```

## 배포

```powershell
aws login                       # 브라우저 로그인으로 임시 자격 증명 받기
./scripts/deploy.ps1
```

## 방명록 백엔드

| 리소스 | 이름 | 설정 |
|--------|------|------|
| DynamoDB 테이블 | Guestbook | 파티션 키 pk(S), 정렬 키 sk(S), 온디맨드 |
| AppSync API | portfolio-guestbook-api | API 키 인증, 키 만료 2027-11-30 |
| 데이터 원본 | GuestbookTable | Guestbook 테이블, 서비스 역할 사용 |
| IAM 역할 | service-role/appsync-portfolio-guestbook-role | 이 API만 맡을 수 있고, Guestbook에 Query와 PutItem만 허용 |

- 모든 글은 pk = GUESTBOOK, sk = 작성시각#id 로 저장하고, listEntries가 sk 역순으로 조회한다.
- 리졸버 코드를 AWS CLI로 올릴 때는 `$env:AWS_CLI_FILE_ENCODING="UTF-8"`을 먼저 설정한다. 한글 주석 때문에 기본 인코딩(cp949)으로는 파일을 읽지 못한다.
