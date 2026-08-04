import { lazy, Suspense } from "react";
import { drive } from "./driveState";
import { BOARDS } from "./three/boards";
import NavBar from "./components/NavBar";
import FocusBar from "./components/FocusBar";
import WrapVeil from "./components/WrapVeil";
import EndCard from "./components/EndCard";
import Controls from "./components/Controls";
import IgnitionHint from "./components/IgnitionHint";
import EggToast from "./components/EggToast";
import Home from "./components/Home";
import Stages from "./components/Stages";
import Campaign from "./components/Campaign";
import Education from "./components/Education";
import Skills from "./components/Skills";
import About from "./components/About";
import Contact from "./components/Contact";
import Footer from "./components/Footer";

// three.js is code-split so the hero paints without it.
const Scene = lazy(() => import("./three/Scene"));

const hasWebGL = () => {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
};

// The boards live inside the 3D scene. If the scene can't run — reduced
// motion, or no WebGL — the same components render as a plain stacked page,
// so nobody is left with an empty site.
const drivable = !drive.reduced && hasWebGL();

const FLAT = [
  ["stages", <Stages key="s" />],
  ["campaign", <Campaign key="c" />],
  ["education", <Education key="e" />],
  ["skills", <Skills key="k" />],
  ["about", <About key="a" />],
  ["contact", <Contact key="t" />],
];

function App() {
  return (
    <>
      {drivable && (
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
      )}
      <NavBar />

      <main className={drivable ? "driving" : "flat"}>
        <Home />

        {drivable
          ? // scroll length and anchor targets; the content is on the boards
            BOARDS.map(({ id }) => (
              <section key={id} id={id} className="spacer" aria-hidden="true" />
            ))
          : FLAT.map(([id, node]) => (
              <section key={id} id={id} className="flat-section">
                {node}
              </section>
            ))}
      </main>

      <Footer />
      {drivable && <FocusBar />}
      {drivable && <WrapVeil />}
      {drivable && <EndCard />}
      {drivable && <Controls />}
      {drivable && <IgnitionHint />}
      {drivable && <EggToast />}
    </>
  );
}

export default App;
