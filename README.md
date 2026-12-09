# 라이브 코딩: 뉴스 피드 (무한 스크롤 + 좋아요)

`src/Feed/index.tsx` 의 `Feed` 컴포넌트를 완성하세요.
요구사항은 `src/Feed/Feed.test.tsx` 에 **1~4단계**로 정의되어 있습니다.
**1단계부터 차례대로** 구현하고, 단계마다 테스트를 통과시킨 뒤 다음 단계로 넘어가 주세요.

- 외부 라이브러리 없이 React 만으로 구현해주세요. (TanStack Query 등 사용 시 면접관과 먼저 상의)
- 테스트 파일은 수정하지 마세요.
- 테스트는 화면에 보이는 텍스트, 역할(role), 접근성 속성으로만 확인합니다.
- jsdom 에는 `IntersectionObserver` 가 없어서 테스트가 가짜를 넣어줍니다. 목록 끝에 둔 요소를 `IntersectionObserver` 로 관찰하면 테스트의 `scrollToBottom()` 이 "끝이 보였다" 고 알려줍니다.

## 실행

```bash
npm install
npm run dev      # 브라우저에서 확인 (가짜 API: 총 47개, 가끔 실패함)
npm run test:1   # 1단계 테스트만
npm run test:2
npm run test:3
npm run test:4
npm test         # 전체 (watch 모드)
```

## API (`src/Feed/types.ts`)

```ts
type Post = { id: string; author: string; text: string; likeCount: number; likedByMe: boolean };
type FeedPage = { items: Post[]; nextCursor: string | null };  // 마지막 페이지면 null

type FeedApi = {
  fetchFeed: (cursor: string | null) => Promise<FeedPage>;  // null = 첫 페이지
  like: (postId: string) => Promise<void>;
  unlike: (postId: string) => Promise<void>;
};
```

## 화면 규칙

| 상황 | 표시 |
| --- | --- |
| 게시글 목록 | `role="feed"` 안에 게시글마다 `<article>`: 작성자, 본문, 좋아요 버튼 |
| 좋아요 버튼 | 텍스트 `좋아요 {숫자}`, 눌린 상태는 `aria-pressed="true"` |
| 로딩 중 | feed 에 `aria-busy="true"` |
| 첫 페이지 로딩 | `불러오는 중...` |
| 첫 페이지 실패 | `role="alert"` 로 `피드를 불러오지 못했습니다` + `다시 시도` 버튼 |
| 게시글 없음 | `아직 게시글이 없습니다` |
| 다음 페이지 로딩 | `더 불러오는 중...` |
| 다음 페이지 실패 | `role="alert"` 로 `다음 게시글을 불러오지 못했습니다` + `다시 시도` 버튼 |
| 마지막 페이지 | `모든 게시글을 확인했습니다` |
| 좋아요 실패 | `role="alert"` 로 `좋아요를 반영하지 못했습니다` |

## 단계별 요구사항과 배점 (100점)

### 1단계: 첫 페이지 (15점, 테스트 4개)
- 마운트되면 `fetchFeed(null)` 을 한 번 호출하고 로딩을 표시한다
- 게시글을 그리고, 빈 피드와 에러(+ 다시 시도)를 처리한다

### 2단계: 무한 스크롤 (35점, 테스트 6개)
- 목록 끝이 보이면 `nextCursor` 로 다음 페이지를 요청하고 뒤에 붙인다
- 요청 중에는 다시 스크롤해도 중복 요청하지 않는다
- 마지막 페이지면 더 요청하지 않는다
- 이미 보여준 게시글이 다음 페이지에 또 오면 한 번만 보여준다
- 다음 페이지가 실패해도 기존 게시글은 유지하고, 같은 커서로 다시 시도할 수 있다

### 3단계: 좋아요 (25점, 테스트 5개)
- 누르면 응답을 기다리지 않고 바로 화면에 반영한다 (낙관적 업데이트)
- 상태에 따라 `like` 또는 `unlike` 를 호출한다
- 실패하면 원래대로 되돌리고 에러를 알린다

### 4단계: 연타와 응답 순서 (25점, 테스트 4개)
- 응답을 기다리는 중에도 버튼을 막지 않는다. 누를 때마다 화면과 요청이 순서대로 따라간다
- 마지막 요청이 실패하면 그 직전 상태로 되돌린다
- 이전 요청이 늦게 실패해도, 그 뒤에 누른 상태를 덮어쓰지 않는다
- 다음 페이지를 불러와도 눌러 둔 좋아요 상태가 유지된다

단계 점수는 통과한 테스트 비율로 계산합니다.
