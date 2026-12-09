import type { FeedApi } from "./types";

type Props = {
  api: FeedApi;
};

/**
 * 뉴스 피드를 완성해주세요.
 * 요구사항은 README.md 와 Feed.test.tsx 를 참고하세요.
 *
 * - 첫 페이지 로딩 / 빈 피드 / 에러 + 다시 시도
 * - 목록 끝이 보이면 다음 페이지 (IntersectionObserver)
 * - 좋아요 낙관적 업데이트와 실패 시 롤백
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export default function Feed({ api }: Props) {
  return <div role="feed">{/* TODO */}</div>;
}
