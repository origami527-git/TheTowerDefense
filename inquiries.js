(() => {
  const dialog = document.getElementById("inquiry-dialog");
  const form = document.getElementById("inquiry-form");
  const fields = form.querySelector("fieldset");
  const send = document.getElementById("send-inquiry");
  const status = document.getElementById("inquiry-status");
  const close = document.getElementById("close-inquiry");
  document.getElementById("open-inquiry").onclick = () => {
    if (!send.disabled) {
      form.hidden = send.hidden = false;
      status.textContent = "";
    }
    dialog.showModal();
  };
  close.onclick = () => dialog.close();
  form.onsubmit = async event => {
    event.preventDefault();
    if (send.disabled || form.hidden) return;
    const body = Object.fromEntries(new FormData(form));
    if (!body.message.trim()) {
      status.textContent = t("本文を入力してください。");
      form.elements.message.focus();
      return;
    }
    fields.disabled = send.disabled = true;
    status.textContent = t("送信中…");
    try {
      const response = await fetch("/api/inquiries", {
        method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
      });
      if (response.status === 429) {
        status.textContent = t("しばらく待ってから送信してください。");
      } else if (response.status === 400) {
        status.textContent = t("入力内容を確認してください。");
      } else if (response.status === 201 && (await response.json()).ok) {
        form.reset();
        form.hidden = send.hidden = true;
        status.textContent = t("お問い合わせを受け付けました。");
        if (dialog.open) close.focus();
      } else {
        throw new Error("Unexpected response");
      }
    } catch {
      status.textContent = t("送信を確認できませんでした。時間をおいて再度お試しください。");
    } finally {
      fields.disabled = send.disabled = false;
    }
  };
})();
