// Admin resources manuscripts notice: builds the shared sidebar and top bar
// and requires a session, like every other admin shell page. The page itself
// only links to the manuscripts registry editor.

document.addEventListener("DOMContentLoaded", async function () {
  var adminShell = document.querySelector(".admin-shell");
  AdminLayout.injectSidebar(adminShell, "manuscripts");
  AdminLayout.injectTopbar(adminShell, "Manuscripts");
  await AdminAuth.requireSession();
});
