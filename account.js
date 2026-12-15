function createAccountController({get, t, getProgress, applyProgress, hasActiveRun}) {
  let cloudAccount = null;
  const accountDialog = get("account-dialog");
  const accountForm = get("account-form");
  const accountMessage = get("account-message");
  const cloudStatus = get("cloud-status");
  let cloudStatusMessage = "";
  let cloudStatusTimer;
  let accountBusy = false;
  let accountOpened = false;
  let cloudSaving = false;
  let cloudIssue = "";
  let pendingCloudSave = null;
  const accountErrors = {
    invalid_credentials:"入力欄の条件を確認してください。",
    login_failed:"ユーザー名またはパスワードが違います。",
    username_taken:"このユーザー名はすでに登録されています。",
    rate_limited:"試行が多すぎます。少し待ってから再試行してください。",
    save_conflict:"別の端末に新しいセーブがあります。クラウドの進行を読み込んでください。",
    session_expired:"ログインの有効期限が切れました。同じアカウントでログインしてください。",
    invalid_save:"進行データを保存できませんでした。"
  };

  async function accountRequest(method, body) {
    const response = await fetch("/api/account", {
      method,
      headers:body ? {"Content-Type":"application/json"} : undefined,
      body:body ? JSON.stringify(body) : undefined,
      cache:"no-store"
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data;
  }

  function updateAccountControls() {
    get("open-account").textContent = t(cloudAccount ? "アカウント" : "ログイン・新規登録");
    accountForm.hidden = Boolean(cloudAccount) && cloudIssue !== "session_expired";
    get("account-signed-in").hidden = !cloudAccount;
    get("account-username").textContent = cloudAccount?.username ?? "";
    get("cloud-save-now").disabled = !cloudAccount || cloudSaving || accountBusy ||
      cloudIssue === "save_conflict" || cloudIssue === "session_expired";
    get("cloud-retry").hidden = !pendingCloudSave || Boolean(cloudIssue && cloudIssue !== "network");
    get("cloud-retry").disabled = cloudSaving || accountBusy;
    get("cloud-reload").hidden = cloudIssue !== "save_conflict";
    get("cloud-reload").disabled = accountBusy;
    get("account-logout").disabled = cloudSaving || accountBusy;
    for (const button of accountForm.querySelectorAll("button")) {
      button.disabled = accountBusy || (button.value === "register" && Boolean(cloudAccount));
    }
  }

  function showCloudStatus(message = "", duration = 0) {
    clearTimeout(cloudStatusTimer);
    cloudStatusMessage = message;
    renderCloudStatus();
    if (duration) cloudStatusTimer = setTimeout(() => showCloudStatus(), duration);
  }

  function renderCloudStatus() {
    const message = cloudStatusMessage ? t(cloudStatusMessage)
      : cloudAccount ? t("{0}でログイン中", cloudAccount.username) : "";
    cloudStatus.hidden = !message;
    cloudStatus.textContent = message;
  }

  function setCloudAccount(data, keepCurrentRun = false) {
    cloudAccount = data?.username ? {username:data.username, version:data.version} : null;
    pendingCloudSave = null;
    cloudIssue = "";
    if (!keepCurrentRun) {
      applyProgress(data);
    }
    updateAccountControls();
    showCloudStatus();
  }

  async function restoreCloudSession() {
    if (location.protocol === "file:") return;
    try {
      const data = await accountRequest("GET");
      if (data.username && !accountOpened && !cloudAccount && !hasActiveRun()) setCloudAccount(data);
    } catch {
      // Guest play remains available when the connection is unavailable.
    }
  }

  function queueCloudSave() {
    if (!cloudAccount) return;
    pendingCloudSave = {...getProgress()};
    if (cloudIssue !== "save_conflict" && cloudIssue !== "session_expired") void sendCloudSave();
  }

  async function sendCloudSave() {
    if (!cloudAccount || cloudSaving || accountBusy || !pendingCloudSave) return;
    cloudSaving = true;
    cloudIssue = "";
    updateAccountControls();
    accountMessage.textContent = t("クラウドに保存中…");
    showCloudStatus("クラウドに保存中…");
    try {
      while (pendingCloudSave) {
        const snapshot = pendingCloudSave;
        const result = await accountRequest("PUT", {
          username:cloudAccount.username, version:cloudAccount.version, progress:snapshot
        });
        cloudAccount.version = result.version;
        if (pendingCloudSave === snapshot) pendingCloudSave = null;
      }
      accountMessage.textContent = t("クラウドに保存しました。");
      showCloudStatus("クラウドに保存しました。", 3000);
    } catch (error) {
      cloudIssue = ["save_conflict", "session_expired", "invalid_save"].includes(error.message) ? error.message : "network";
      const message = accountErrors[cloudIssue] ?? "クラウドに保存できませんでした。アカウント画面から再試行できます。";
      accountMessage.textContent = t(message);
      showCloudStatus(message, 8000);
    } finally {
      cloudSaving = false;
      updateAccountControls();
    }
  }

  get("open-account").onclick = () => {
    accountOpened = true;
    updateAccountControls();
    accountDialog.showModal();
  };
  get("cloud-retry").onclick = sendCloudSave;
  get("cloud-save-now").onclick = queueCloudSave;

  accountForm.onsubmit = async event => {
    event.preventDefault();
    if (accountBusy || cloudSaving) return;
    const action = event.submitter?.value ?? "login";
    const fields = new FormData(accountForm);
    const username = fields.get("username");
    if (cloudAccount && username.toLowerCase() !== cloudAccount.username.toLowerCase()) {
      accountMessage.textContent = t("保存を再開するには同じアカウントでログインしてください。");
      return;
    }
    const registering = action === "register";
    if (!registering && !cloudAccount && hasActiveRun() && !window.confirm(t("ログインすると現在の挑戦は終了します。続けますか？"))) return;
    accountBusy = true;
    accountMessage.textContent = t("接続中…");
    updateAccountControls();
    try {
      const data = await accountRequest("POST", {action, username, password:fields.get("password")});
      if (cloudAccount && cloudIssue === "session_expired") {
        cloudIssue = data.version === cloudAccount.version ? "" : "save_conflict";
        if (cloudIssue) {
          accountMessage.textContent = t(accountErrors[cloudIssue]);
          showCloudStatus(accountErrors[cloudIssue], 8000);
        } else {
          accountMessage.textContent = "";
          accountDialog.close();
        }
      } else {
        const keepCurrentRun = registering && data.progress == null;
        setCloudAccount(data, keepCurrentRun);
        if (keepCurrentRun) queueCloudSave();
        accountMessage.textContent = "";
        accountDialog.close();
      }
    } catch (error) {
      accountMessage.textContent = t(accountErrors[error.message] ?? "ログインサービスに接続できませんでした。");
    } finally {
      accountForm.elements.password.value = "";
      accountBusy = false;
      updateAccountControls();
      if (!cloudIssue && pendingCloudSave) void sendCloudSave();
    }
  };

  get("cloud-reload").onclick = async () => {
    if (accountBusy || cloudSaving ||
        !window.confirm(t("クラウドの進行を読み込みます。この端末でまだ保存していない進行と現在の挑戦は失われます。"))) return;
    accountBusy = true;
    updateAccountControls();
    try {
      const data = await accountRequest("GET");
      if (data.username !== cloudAccount.username) throw new Error("session_expired");
      setCloudAccount(data);
      accountMessage.textContent = "";
      accountDialog.close();
    } catch (error) {
      if (error.message === "session_expired") cloudIssue = "session_expired";
      accountMessage.textContent = t(accountErrors[error.message] ?? "クラウドの進行を読み込めませんでした。");
    } finally {
      accountBusy = false;
      updateAccountControls();
    }
  };

  get("account-logout").onclick = async () => {
    if (accountBusy || cloudSaving ||
        !window.confirm(t("ログアウトしますか？ 前回のクラウド保存以降に変更した進行は反映されません。"))) return;
    accountBusy = true;
    updateAccountControls();
    try {
      await accountRequest("DELETE");
      setCloudAccount(null);
      accountForm.reset();
      accountMessage.textContent = "";
      accountDialog.close();
    } catch {
      accountMessage.textContent = t("ログアウトできませんでした。接続を確認して再試行してください。");
    } finally {
      accountBusy = false;
      updateAccountControls();
    }
  };

  return {
    isSignedIn: () => Boolean(cloudAccount),
    pausesGame: () => accountDialog.open || accountBusy,
    queueCloudSave,
    renderCloudStatus,
    updateAccountControls,
    restoreCloudSession
  };
}
