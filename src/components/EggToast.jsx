import React, { useEffect, useState } from "react";

// One-line reward messages for found secrets. Fired from anywhere via
// window.dispatchEvent(new CustomEvent("egg:toast", { detail: { text } })).
const EggToast = () => {
  const [toast, setToast] = useState(null);

  useEffect(() => {
    let timer;
    const show = (e) => {
      setToast(e.detail.text);
      clearTimeout(timer);
      timer = setTimeout(() => setToast(null), 3800);
    };
    window.addEventListener("egg:toast", show);
    return () => {
      window.removeEventListener("egg:toast", show);
      clearTimeout(timer);
    };
  }, []);

  if (!toast) return null;
  return (
    <div className="egg-toast" role="status">
      {toast}
    </div>
  );
};

export default EggToast;
