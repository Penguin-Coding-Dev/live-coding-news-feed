import type { FeedApi, Post } from "./Feed/types";

/**
 * 가짜 피드 API
 * - 한 페이지 10개, 총 47개 (5페이지)
 * - 응답 지연 400 ~ 1200ms
 * - 피드 요청은 15% 확률로 실패
 * - 좋아요/취소는 20% 확률로 실패 (롤백 확인용)
 */
const AUTHORS = ["채동", "민지", "현우", "서연", "지훈", "하은", "도윤", "수아"];
const TEXTS = [
  "오늘 점심 뭐 먹지",
  "리액트 19 써보신 분?",
  "출근길 지하철에서 코드 리뷰 중",
  "주말에 한강 다녀왔어요",
  "TypeScript satisfies 진짜 편하네요",
  "커피 세 잔째",
  "라이브 코딩 면접 준비 중입니다",
  "드디어 배포 완료",
];

const ALL: Post[] = Array.from({ length: 47 }, (_, i) => ({
  id: `post-${i + 1}`,
  author: AUTHORS[i % AUTHORS.length],
  text: `${TEXTS[i % TEXTS.length]} (#${i + 1})`,
  likeCount: (i * 7) % 23,
  likedByMe: i % 5 === 0,
}));

const PAGE_SIZE = 10;
const wait = () => new Promise((r) => setTimeout(r, 400 + Math.random() * 800));
const maybeFail = async (rate: number) => {
  await wait();
  if (Math.random() < rate) throw new Error("서버 오류");
};

export const api: FeedApi = {
  async fetchFeed(cursor) {
    await maybeFail(0.15);
    const start = cursor ? Number(cursor) : 0;
    const items = ALL.slice(start, start + PAGE_SIZE).map((p) => ({ ...p }));
    const next = start + PAGE_SIZE;
    return { items, nextCursor: next < ALL.length ? String(next) : null };
  },
  like: () => maybeFail(0.2),
  unlike: () => maybeFail(0.2),
};
