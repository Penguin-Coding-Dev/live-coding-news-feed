import Feed from "./Feed";
import { api } from "./api";

export default function App() {
  return (
    <main style={{ maxWidth: 560, margin: "40px auto", fontFamily: "sans-serif" }}>
      <h1>홈 피드</h1>
      <Feed api={api} />
    </main>
  );
}
