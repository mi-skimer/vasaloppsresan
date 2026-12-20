// Isolated, read-only Vasaloppsresan shell. Supabase sessions stay in memory.
export function ownerShell(
  root,
  { trainingRows, user, linkedAt, logout, update, unlink },
) {
  const tag = (parent, name, text = "") => {
    const e = document.createElement(name);
    e.textContent = text;
    parent.append(e);
    return e;
  };
  root.replaceChildren();
  const nav = tag(root, "nav");
  nav.className = "ownerNav";
  nav.setAttribute("aria-label", "Vasaloppsresan");
  const training = tag(root, "div"),
    lab = tag(root, "div"),
    account = tag(root, "div");
  const views = [training, lab, account];
  const tabs = ["Träning", "Skidmatch", "Konto"].map((name, i) => {
    const b = tag(nav, "button", name);
    b.onclick = () => {
      show(i);
      if (i === 2) root.scrollIntoView({ block: "start" });
    };
    return b;
  });
  function show(index) {
    views.forEach((v, i) => {
      v.hidden = i !== index;
      tabs[i].setAttribute("aria-pressed", String(index === i));
    });
  }
  tag(training, "h2", "Träningsplan");
  const info = tag(training, "p", "Läsbehörighet · inga träningspass ändras.");
  const list = tag(training, "div");
  let loaded = false;
  tabs[0].onclick = async () => {
    show(0);
    if (loaded) return;
    loaded = true;
    try {
      const data = await trainingRows();
      if (!Array.isArray(data) || data.some((row) => row.user_id !== user))
        throw Error();
      if (!root.contains(training)) return;
      info.textContent = data.length
        ? "Upp till 30 planerade pass · skrivskyddad vy"
        : "Inga planerade pass.";
      for (const row of data)
        tag(
          list,
          "p",
          row.season +
            " · v. " +
            row.week +
            " · " +
            row.name +
            " · " +
            row.planned_minutes +
            " min",
        );
    } catch {
      info.textContent = "Planen kunde inte hämtas. Öppna fliken igen.";
      loaded = false;
    }
  };
  tag(account, "h2", "Konto");
  tag(account, "button", "Logga ut").onclick = () => logout();
  tag(
    account,
    "p",
    "Avslutar Vasaloppsresan och Skidmatch i alla flikar här. Dina sparade tester och kontokopplingen finns kvar.",
  );
  tag(account, "h3", "Kopplat Skidmatch-konto");
  tag(
    account,
    "p",
    "Registret kopierades " +
      new Date(linkedAt).toLocaleString("sv-SE") +
      ". Verifiera Skidmatch på nytt för att läsa in ändringar. Utgångna par behålls i historiken.",
  );
  tag(account, "button", "Uppdatera skidregister").onclick = update;
  tag(account, "button", "Ta bort koppling").onclick = async () => {
    if (!confirm("Koppla från Skidmatch och logga ut? Testhistoriken sparas."))
      return;
    try {
      await unlink();
    } catch {
      tag(account, "p", "Kopplingen kunde inte tas bort. Försök igen.");
    }
  };

  show(1);
  return lab;
}
