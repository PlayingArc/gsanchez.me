
      // Restores a saved theme before anything paints (src/lib/theme.ts).
      try {
        const t = localStorage.getItem("mor-theme");
        if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t);
      } catch {}
    