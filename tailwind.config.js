module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#12101B", // page
        surface: "#1C1930", // cards, panels
        rule: "#2E2A46", // borders, empty meter segments
        dim: "#9A93B0", // secondary text
        fg: "#EDE9F5", // primary text
        // three accents, each carrying a meaning — not decoration
        gold: "#FFD23F", // score / XP / current stage
        coral: "#FF4D6D", // boss / difficulty / danger
        cyan: "#4CC9F0", // cleared / live
      },
      fontFamily: {
        display: ["Bungee", "system-ui", "sans-serif"],
        sans: ['"Chakra Petch"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
