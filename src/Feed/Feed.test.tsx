import { act, fireEvent, render, screen, within } from "@testing-library/react";
import Feed from "./index";
import type { FeedApi, FeedPage, Post } from "./types";

/* ------------------------------------------------------------------ */
/* 테스트 헬퍼                                                          */
/* ------------------------------------------------------------------ */

/** 테스트에서 원하는 시점에 resolve / reject 할 수 있는 Promise */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type Deferred<T> = ReturnType<typeof deferred<T>>;

/** 호출될 때마다 새 deferred 를 만들어 돌려주는 API mock */
function createApi() {
  const feedCalls: Deferred<FeedPage>[] = [];
  const likeCalls: Deferred<void>[] = [];
  const unlikeCalls: Deferred<void>[] = [];
  const api = {
    fetchFeed: vi.fn<FeedApi["fetchFeed"]>(() => {
      const d = deferred<FeedPage>();
      feedCalls.push(d);
      return d.promise;
    }),
    like: vi.fn<FeedApi["like"]>(() => {
      const d = deferred<void>();
      likeCalls.push(d);
      return d.promise;
    }),
    unlike: vi.fn<FeedApi["unlike"]>(() => {
      const d = deferred<void>();
      unlikeCalls.push(d);
      return d.promise;
    }),
  };
  return { api, feedCalls, likeCalls, unlikeCalls };
}

const post = (n: number, overrides: Partial<Post> = {}): Post => ({
  id: `p${n}`,
  author: `user${n}`,
  text: `게시글 ${n}`,
  likeCount: n,
  likedByMe: false,
  ...overrides,
});

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => post(from + i));

/**
 * IntersectionObserver mock.
 * jsdom 에는 IntersectionObserver 가 없어서 테스트에서 직접 만들어 씁니다.
 * scrollToBottom() 은 "관찰 중인 모든 요소가 화면에 들어왔다" 고 알려줍니다.
 */
class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  elements = new Set<Element>();
  constructor(public callback: IntersectionObserverCallback) {
    MockIntersectionObserver.instances.push(this);
  }
  observe(el: Element) {
    this.elements.add(el);
  }
  unobserve(el: Element) {
    this.elements.delete(el);
  }
  disconnect() {
    this.elements.clear();
  }
  takeRecords() {
    return [];
  }
}

function scrollToBottom() {
  act(() => {
    MockIntersectionObserver.instances.forEach((io) => {
      if (io.elements.size === 0) return;
      const entries = [...io.elements].map(
        (target) => ({ isIntersecting: true, target }) as IntersectionObserverEntry
      );
      io.callback(entries, io as unknown as IntersectionObserver);
    });
  });
}

/** Promise 를 resolve/reject 한 뒤 React 업데이트까지 반영 */
async function settle(fn: () => void) {
  await act(async () => {
    fn();
  });
}

function setup() {
  const mock = createApi();
  render(<Feed api={mock.api} />);
  return mock;
}

/** 첫 페이지를 받아 둔 상태로 시작 */
async function setupWithFirstPage(page: FeedPage = { items: range(1, 3), nextCursor: "c1" }) {
  const mock = setup();
  await settle(() => mock.feedCalls[0].resolve(page));
  return mock;
}

const articles = () => screen.queryAllByRole("article");
const likeButton = (article: HTMLElement) => within(article).getByRole("button", { name: /^좋아요/ });

beforeEach(() => {
  MockIntersectionObserver.instances = [];
  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/* ------------------------------------------------------------------ */
/* 1단계: 첫 페이지                                                      */
/* ------------------------------------------------------------------ */

describe("1단계: 첫 페이지", () => {
  it("처음 렌더링되면 첫 페이지(cursor=null)를 한 번 요청하고 '불러오는 중...' 을 보여준다", () => {
    const { api } = setup();

    expect(api.fetchFeed).toHaveBeenCalledTimes(1);
    expect(api.fetchFeed).toHaveBeenCalledWith(null);
    expect(screen.getByText("불러오는 중...")).toBeInTheDocument();
    expect(screen.getByRole("feed")).toHaveAttribute("aria-busy", "true");
  });

  it("응답이 오면 게시글마다 article 로 작성자, 본문, 좋아요 버튼을 보여준다", async () => {
    await setupWithFirstPage({ items: [post(1), post(2, { likedByMe: true })], nextCursor: "c1" });

    expect(screen.queryByText("불러오는 중...")).not.toBeInTheDocument();
    expect(screen.getByRole("feed")).toHaveAttribute("aria-busy", "false");

    const [first, second] = articles();
    expect(articles()).toHaveLength(2);
    expect(within(first).getByText("user1")).toBeInTheDocument();
    expect(within(first).getByText("게시글 1")).toBeInTheDocument();
    expect(likeButton(first)).toHaveTextContent("좋아요 1");
    expect(likeButton(first)).toHaveAttribute("aria-pressed", "false");
    expect(likeButton(second)).toHaveTextContent("좋아요 2");
    expect(likeButton(second)).toHaveAttribute("aria-pressed", "true");
  });

  it("게시글이 하나도 없으면 '아직 게시글이 없습니다' 를 보여준다", async () => {
    await setupWithFirstPage({ items: [], nextCursor: null });

    expect(screen.getByText("아직 게시글이 없습니다")).toBeInTheDocument();
    expect(articles()).toHaveLength(0);
  });

  it("첫 요청이 실패하면 에러(role=alert)와 '다시 시도' 버튼을 보여주고, 누르면 다시 요청한다", async () => {
    const { api, feedCalls } = setup();
    await settle(() => feedCalls[0].reject(new Error("500")));

    expect(screen.getByRole("alert")).toHaveTextContent("피드를 불러오지 못했습니다");

    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));

    expect(api.fetchFeed).toHaveBeenCalledTimes(2);
    expect(api.fetchFeed).toHaveBeenLastCalledWith(null);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await settle(() => feedCalls[1].resolve({ items: range(1, 2), nextCursor: null }));
    expect(articles()).toHaveLength(2);
  });
});

/* ------------------------------------------------------------------ */
/* 2단계: 무한 스크롤                                                    */
/* ------------------------------------------------------------------ */

describe("2단계: 무한 스크롤", () => {
  it("첫 페이지를 받기 전에는 스크롤해도 다음 페이지를 요청하지 않는다", () => {
    const { api } = setup();

    scrollToBottom();

    expect(api.fetchFeed).toHaveBeenCalledTimes(1);
  });

  it("목록 끝이 보이면 nextCursor 로 다음 페이지를 요청하고, 받은 게시글을 뒤에 붙인다", async () => {
    const { api, feedCalls } = await setupWithFirstPage();

    scrollToBottom();

    expect(api.fetchFeed).toHaveBeenCalledTimes(2);
    expect(api.fetchFeed).toHaveBeenLastCalledWith("c1");
    expect(screen.getByText("더 불러오는 중...")).toBeInTheDocument();
    // 기존 게시글은 그대로 보여야 한다
    expect(articles()).toHaveLength(3);

    await settle(() => feedCalls[1].resolve({ items: range(4, 6), nextCursor: "c2" }));

    expect(screen.queryByText("더 불러오는 중...")).not.toBeInTheDocument();
    expect(articles().map((a) => within(a).getByText(/^게시글/).textContent)).toEqual([
      "게시글 1",
      "게시글 2",
      "게시글 3",
      "게시글 4",
      "게시글 5",
      "게시글 6",
    ]);

    scrollToBottom();
    expect(api.fetchFeed).toHaveBeenLastCalledWith("c2");
  });

  it("다음 페이지를 불러오는 중에는 다시 스크롤해도 중복 요청하지 않는다", async () => {
    const { api } = await setupWithFirstPage();

    scrollToBottom();
    scrollToBottom();
    scrollToBottom();

    expect(api.fetchFeed).toHaveBeenCalledTimes(2);
  });

  it("마지막 페이지(nextCursor=null)를 받으면 더 요청하지 않고 '모든 게시글을 확인했습니다' 를 보여준다", async () => {
    const { api, feedCalls } = await setupWithFirstPage();

    scrollToBottom();
    await settle(() => feedCalls[1].resolve({ items: range(4, 5), nextCursor: null }));

    expect(screen.getByText("모든 게시글을 확인했습니다")).toBeInTheDocument();

    scrollToBottom();
    expect(api.fetchFeed).toHaveBeenCalledTimes(2);
  });

  it("다음 페이지에 이미 보여준 게시글이 섞여 오면 중복 없이 한 번만 보여준다", async () => {
    const { feedCalls } = await setupWithFirstPage();

    scrollToBottom();
    // 그사이 새 글이 올라와서 p3 이 다음 페이지에도 다시 포함된 상황
    await settle(() => feedCalls[1].resolve({ items: range(3, 5), nextCursor: "c2" }));

    expect(articles()).toHaveLength(5);
    expect(screen.getAllByText("게시글 3")).toHaveLength(1);
  });

  it("다음 페이지 요청이 실패해도 기존 게시글은 유지하고, '다시 시도' 로 같은 커서를 다시 요청한다", async () => {
    const { api, feedCalls } = await setupWithFirstPage();

    scrollToBottom();
    await settle(() => feedCalls[1].reject(new Error("timeout")));

    expect(articles()).toHaveLength(3);
    expect(screen.getByRole("alert")).toHaveTextContent("다음 게시글을 불러오지 못했습니다");

    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));

    expect(api.fetchFeed).toHaveBeenCalledTimes(3);
    expect(api.fetchFeed).toHaveBeenLastCalledWith("c1");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

/* ------------------------------------------------------------------ */
/* 3단계: 좋아요 (낙관적 업데이트)                                         */
/* ------------------------------------------------------------------ */

describe("3단계: 좋아요", () => {
  it("좋아요를 누르면 응답을 기다리지 않고 바로 반영하고, like API 를 호출한다", async () => {
    const { api } = await setupWithFirstPage();
    const [first] = articles();

    fireEvent.click(likeButton(first));

    expect(api.like).toHaveBeenCalledWith("p1");
    expect(likeButton(first)).toHaveAttribute("aria-pressed", "true");
    expect(likeButton(first)).toHaveTextContent("좋아요 2");
  });

  it("이미 누른 좋아요를 다시 누르면 바로 취소되고, unlike API 를 호출한다", async () => {
    const { api } = await setupWithFirstPage({
      items: [post(1, { likedByMe: true, likeCount: 5 })],
      nextCursor: null,
    });
    const [first] = articles();

    fireEvent.click(likeButton(first));

    expect(api.unlike).toHaveBeenCalledWith("p1");
    expect(likeButton(first)).toHaveAttribute("aria-pressed", "false");
    expect(likeButton(first)).toHaveTextContent("좋아요 4");
  });

  it("성공하면 바뀐 상태를 그대로 유지한다", async () => {
    const { likeCalls } = await setupWithFirstPage();
    const [first] = articles();

    fireEvent.click(likeButton(first));
    await settle(() => likeCalls[0].resolve());

    expect(likeButton(first)).toHaveAttribute("aria-pressed", "true");
    expect(likeButton(first)).toHaveTextContent("좋아요 2");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("실패하면 원래대로 되돌리고 '좋아요를 반영하지 못했습니다' 를 알린다", async () => {
    const { likeCalls } = await setupWithFirstPage();
    const [first] = articles();

    fireEvent.click(likeButton(first));
    await settle(() => likeCalls[0].reject(new Error("500")));

    expect(likeButton(first)).toHaveAttribute("aria-pressed", "false");
    expect(likeButton(first)).toHaveTextContent("좋아요 1");
    expect(screen.getByRole("alert")).toHaveTextContent("좋아요를 반영하지 못했습니다");
  });

  it("한 게시글의 좋아요는 다른 게시글에 영향을 주지 않는다", async () => {
    await setupWithFirstPage();
    const [first, second] = articles();

    fireEvent.click(likeButton(first));

    expect(likeButton(second)).toHaveAttribute("aria-pressed", "false");
    expect(likeButton(second)).toHaveTextContent("좋아요 2");
  });
});

/* ------------------------------------------------------------------ */
/* 4단계: 연타와 응답 순서                                                */
/* ------------------------------------------------------------------ */

describe("4단계: 연타와 응답 순서", () => {
  it("응답을 기다리는 중에도 다시 누를 수 있고, 누를 때마다 화면과 요청이 순서대로 따라간다", async () => {
    const { api } = await setupWithFirstPage();
    const [first] = articles();

    fireEvent.click(likeButton(first)); // 좋아요
    fireEvent.click(likeButton(first)); // 취소

    expect(likeButton(first)).toBeEnabled();
    expect(likeButton(first)).toHaveAttribute("aria-pressed", "false");
    expect(likeButton(first)).toHaveTextContent("좋아요 1");
    expect(api.like).toHaveBeenCalledTimes(1);
    expect(api.unlike).toHaveBeenCalledTimes(1);
  });

  it("마지막 요청이 실패하면 그 직전 상태로 되돌린다", async () => {
    const { likeCalls, unlikeCalls } = await setupWithFirstPage();
    const [first] = articles();

    fireEvent.click(likeButton(first)); // 좋아요 (성공 예정)
    fireEvent.click(likeButton(first)); // 취소 (실패 예정)

    await settle(() => likeCalls[0].resolve());
    await settle(() => unlikeCalls[0].reject(new Error("500")));

    // 취소가 실패했으니 '좋아요 누른 상태' 로 돌아가야 한다
    expect(likeButton(first)).toHaveAttribute("aria-pressed", "true");
    expect(likeButton(first)).toHaveTextContent("좋아요 2");
    expect(screen.getByRole("alert")).toHaveTextContent("좋아요를 반영하지 못했습니다");
  });

  it("이전 요청이 늦게 실패해도, 이미 그 뒤에 누른 상태를 덮어쓰지 않는다", async () => {
    const { likeCalls, unlikeCalls } = await setupWithFirstPage();
    const [first] = articles();

    fireEvent.click(likeButton(first)); // 1. 좋아요 (실패 예정)
    fireEvent.click(likeButton(first)); // 2. 취소
    fireEvent.click(likeButton(first)); // 3. 다시 좋아요

    expect(likeButton(first)).toHaveAttribute("aria-pressed", "true");
    expect(likeButton(first)).toHaveTextContent("좋아요 2");

    await settle(() => likeCalls[0].reject(new Error("500")));

    // 사용자의 마지막 의도는 '좋아요' → 1번 요청의 실패로 되돌리면 안 된다
    expect(likeButton(first)).toHaveAttribute("aria-pressed", "true");
    expect(likeButton(first)).toHaveTextContent("좋아요 2");

    await settle(() => unlikeCalls[0].resolve());
    await settle(() => likeCalls[1].resolve());

    expect(likeButton(first)).toHaveAttribute("aria-pressed", "true");
    expect(likeButton(first)).toHaveTextContent("좋아요 2");
  });

  it("다음 페이지를 불러와도 이미 눌러 둔 좋아요 상태는 유지된다", async () => {
    const { feedCalls } = await setupWithFirstPage();

    fireEvent.click(likeButton(articles()[0]));
    scrollToBottom();
    await settle(() => feedCalls[1].resolve({ items: range(4, 5), nextCursor: null }));

    expect(likeButton(articles()[0])).toHaveAttribute("aria-pressed", "true");
    expect(likeButton(articles()[0])).toHaveTextContent("좋아요 2");
  });
});
