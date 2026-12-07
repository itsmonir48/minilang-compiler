import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Loading } from "./components/ui";
import Home from "./pages/Home";

const Compiler = lazy(() => import("./pages/Compiler"));
const Lexer = lazy(() => import("./pages/Lexer"));
const StringsRegex = lazy(() => import("./pages/StringsRegex"));
const Translators = lazy(() => import("./pages/Translators"));
const ParseTree = lazy(() => import("./pages/ParseTree"));
const GrammarWorkbench = lazy(() => import("./pages/GrammarWorkbench"));
const DanglingElse = lazy(() => import("./pages/DanglingElse"));
const TopDown = lazy(() => import("./pages/TopDown"));
const BottomUp = lazy(() => import("./pages/BottomUp"));
const YaccCalc = lazy(() => import("./pages/YaccCalc"));

export default function App() {
  return (
    <Layout>
      <Suspense fallback={<Loading label="Loading page…" />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/compiler" element={<Compiler />} />
          <Route path="/lexer" element={<Lexer />} />
          <Route path="/strings-regex" element={<StringsRegex />} />
          <Route path="/translators" element={<Translators />} />
          <Route path="/parse-tree" element={<ParseTree />} />
          <Route path="/grammar-workbench" element={<GrammarWorkbench />} />
          <Route path="/dangling-else" element={<DanglingElse />} />
          <Route path="/top-down" element={<TopDown />} />
          <Route path="/bottom-up" element={<BottomUp />} />
          <Route path="/yacc-calc" element={<YaccCalc />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}
