// Inserted into an isolated copy of the current application, after onApprovedAuth is defined.
(() => {
  const nav = document.querySelector("nav.app-nav");
  const tab = document.createElement("button"),
    view = document.createElement("section");
  tab.type = "button";
  tab.id = "skidmatchTab";
  tab.hidden = true;
  tab.textContent = "Skidmatch";
  view.id = "skidmatchView";
  view.hidden = true;
  nav.append(tab);
  nav.after(view);
  const account = $("profileTab");
  account.querySelector("span").textContent = "Konto";
  const exit = document.createElement("button");
  exit.type = "button";
  exit.textContent = "Logga ut";
  exit.id = "skidmatchLogout";
  exit.onclick = () => logoutUser();
  $("loggedInBox").prepend(exit);
  let uid = null,
    running;
  function close() {
    running?.abort();
    running = null;
    view.replaceChildren();
    view.hidden = true;
    tab.classList.remove("primary");
  }
  nav.addEventListener(
    "click",
    (e) => {
      if (!tab.contains(e.target)) close();
    },
    true,
  );
  onApprovedAuth((event, session) => {
    const next = session?.user?.id ?? null;
    if (!next || uid !== next) close();
    uid = next;
    tab.hidden = !uid;
  });
  window.addEventListener("pagehide", close);
  tab.onclick = async () => {
    if (!uid || !authenticatedView) return;
    close();
    const owner = uid;
    const controller = (running = new AbortController());
    showAccount(false);
    $("trainingView").hidden = true;
    $("trainingTab").classList.remove("primary");
    tab.classList.add("primary");
    view.hidden = false;
    const jump = document.createElement("button");
    jump.textContent = "Konto";
    jump.onclick = () => account.click();
    const container = document.createElement("div");
    view.append(jump, container);
    const expired = () => {
      if (controller === running) {
        close();
        showAccount(true);
      }
    };
    try {
      await openSkidmatch21(container, {
        owner,
        signal: controller.signal,
        logout: () => logoutUser(),
        expired,
        access: async () => {
          const { data, error } = await vasaloppDB.auth.getSession();
          if (
            error ||
            data?.session?.user?.id !== owner ||
            uid !== owner ||
            running !== controller
          ) {
            expired();
            return null;
          }
          return data.session.access_token;
        },
      });
    } catch {
      if (running === controller) {
        container.replaceChildren();
        container.textContent =
          "Skidmatch är inte tillgängligt. Öppna fliken igen.";
      }
    }
  };
})();
