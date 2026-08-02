import NavBar from "./components/NavBar";
import Home from "./components/Home";
import Stages from "./components/Stages";
import Campaign from "./components/Campaign";
import Skills from "./components/Skills";
import About from "./components/About";
import Contact from "./components/Contact";
import Footer from "./components/Footer";

function App() {
  return (
    <>
      <NavBar />
      <main>
        <Home />
        <Stages />
        <Campaign />
        <Skills />
        <About />
        <Contact />
      </main>
      <Footer />
    </>
  );
}

export default App;
