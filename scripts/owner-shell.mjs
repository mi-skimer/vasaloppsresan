// Isolated, read-only Vasaloppsresan shell. Supabase sessions stay in memory.
export function ownerShell(
  root,
  { client, user, linkedAt, logout, update, unlink },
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
  const training = tag(root, "div"),
    lab = tag(root, "div"),
    account = tag(root, "div");
  const views = [training, lab, account];
  const tabs = ["Träning", "Skidmatch", "Konto"].map((name, i) => {
    const b = tag(nav, "button", name);
    b.onclick = () => show(i);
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
      const { data, error } = await client
        .from("vasalopp_workouts")
        .select("user_id,season,week,name,planned_minutes")
        .eq("user_id", user)
        .order("season", { ascending: false })
        .order("week")
        .limit(30);
      if (error || !Array.isArray(data) || data.some((r) => r.user_id !== user))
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
  tag(account, "h2", "Kopplat Skidmatch-konto");
  tag(
    account,
    "p",
    "Registret kopierades " +
      new Date(linkedAt).toLocaleString("sv-SE") +
      ". Verifiera Skidmatch på nytt när registret ändrats.",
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
  tag(account, "button", "Logga ut från Vasaloppsresan").onclick = logout;
  show(1);
  return lab;
}
