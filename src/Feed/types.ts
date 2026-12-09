export type Post = {
  id: string;
  author: string;
  text: string;
  likeCount: number;
  likedByMe: boolean;
};

export type FeedPage = {
  items: Post[];
  /** 다음 페이지를 요청할 때 넘길 커서. 마지막 페이지면 null */
  nextCursor: string | null;
};

export type FeedApi = {
  /** cursor 가 null 이면 첫 페이지 */
  fetchFeed: (cursor: string | null) => Promise<FeedPage>;
  like: (postId: string) => Promise<void>;
  unlike: (postId: string) => Promise<void>;
};
