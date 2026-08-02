// tailwindcss 3.0.24 predates <alpha-value> in string colour values — it emits
// the placeholder verbatim, which is invalid CSS and silently collapses every
// themed colour to black. The function form has worked since 3.0.
const themed = (name) => ({ opacityValue }) =>
  opacityValue === undefined
    ? `rgb(var(${name}))`
    : `rgb(var(${name}) / ${opacityValue})`;

module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: themed("--ink"),
        surface: themed("--surface"),
        rule: themed("--rule"),
        dim: themed("--dim"),
        fg: themed("--fg"),
        gold: themed("--gold"),
        coral: themed("--coral"),
        cyan: themed("--cyan"),
      },
      fontFamily: {
        display: ["Bungee", "system-ui", "sans-serif"],
        sans: ['"Chakra Petch"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
