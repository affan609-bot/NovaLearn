/* ============================================================
   Forgot / Reset password — 3 steps
   ============================================================ */
(() => {
  const OTP_TTL = 30;
  const RESEND_AFTER = 15;

  const alertBox = document.getElementById("alert");
  const form = document.getElementById("forgot-form");
  const cardTitle = document.getElementById("card-title");
  const subtitle = document.getElementById("subtitle");

  const stepEls = [...document.querySelectorAll(".step")];
  const panels = {
    1: document.getElementById("panel-1"),
    2: document.getElementById("panel-2"),
    3: document.getElementById("panel-3"),
  };

  const state = { step: 1, email: "", resetToken: "" };

  /* ---------- helpers ---------- */
  const showAlert = (message, type = "error") => {
    alertBox.textContent = message;
    alertBox.className = `alert ${type}`;
    alertBox.hidden = false;
    alertBox.style.animation = "none";
    void alertBox.offsetWidth;
    alertBox.style.animation = "";
  };
  const hideAlert = () => (alertBox.hidden = true);

  const setLoading = (btn, loading) => {
    const label = btn.querySelector(".btn-label");
    btn.disabled = loading;
    if (loading) {
      btn.dataset.label = label.textContent;
      label.innerHTML =
        `<span class="spinner" style="display:inline-block;vertical-align:-3px;margin-right:8px;"></span>Please wait…`;
    } else {
      label.textContent = btn.dataset.label || label.textContent;
    }
  };

  const markInvalid = (input, invalid) => input.classList.toggle("is-invalid", invalid);

  document.querySelectorAll(".field input").forEach((input) => {
    input.addEventListener("input", () => input.classList.remove("is-invalid"));
  });

  const titles = {
    1: ["Forgot password?", "Enter your email and we'll send a code"],
    2: ["Enter the code", "Check your inbox — code expires in 30 seconds"],
    3: ["Set new password", "Choose a strong password you haven't used before"],
  };

  const goToStep = (n) => {
    state.step = n;
    Object.entries(panels).forEach(([k, el]) => (el.hidden = Number(k) !== n));
    stepEls.forEach((el) => {
      const s = Number(el.dataset.step);
      el.classList.toggle("is-active", s === n);
      el.classList.toggle("is-done", s < n);
    });
    cardTitle.textContent = titles[n][0];
    subtitle.textContent = titles[n][1];
    hideAlert();
  };

  /* ---------- password peek ---------- */
  document.querySelectorAll(".peek").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.dataset.target);
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      btn.textContent = showing ? "👁" : "🙈";
      input.focus();
    });
  });

  /* ---------- strength meter ---------- */
  const strengthBar = document.getElementById("strength-bar");
  const strengthText = document.getElementById("strength-text");
  const meter = strengthBar.parentElement;

  const passwordScore = (pwd) => {
    let score = 0;
    if (pwd.length >= 6) score++;
    if (pwd.length >= 10) score++;
    if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score++;
    if (/\d/.test(pwd)) score++;
    if (/[^A-Za-z0-9]/.test(pwd)) score++;
    return score;
  };

  document.getElementById("fp-password").addEventListener("input", (e) => {
    const pwd = e.target.value;
    const score = passwordScore(pwd);
    meter.className = "meter";
    if (!pwd) {
      strengthText.textContent = "Use 6+ characters with letters & numbers";
      return;
    }
    if (score <= 2) {
      meter.classList.add("weak");
      strengthText.textContent = "Weak password";
    } else if (score <= 3) {
      meter.classList.add("fair");
      strengthText.textContent = "Fair password";
    } else {
      meter.classList.add("strong");
      strengthText.textContent = "Strong password 💪";
    }
  });

  /* ---------- OTP boxes ---------- */
  const boxes = [...document.querySelectorAll("#otp-boxes input")];
  const otpBoxWrap = document.getElementById("otp-boxes");
  const otpValue = () => boxes.map((b) => b.value).join("");
  const clearBoxes = () =>
    boxes.forEach((b) => {
      b.value = "";
      b.classList.remove("filled");
    });

  const shakeOtp = () => {
    otpBoxWrap.classList.remove("shake");
    void otpBoxWrap.offsetWidth;
    otpBoxWrap.classList.add("shake");
  };

  boxes.forEach((box, i) => {
    box.addEventListener("input", () => {
      box.value = box.value.replace(/\D/g, "").slice(0, 1);
      box.classList.toggle("filled", box.value !== "");
      if (box.value && i < boxes.length - 1) boxes[i + 1].focus();
      if (otpValue().length === 6) verifyOtp();
    });
    box.addEventListener("keydown", (e) => {
      if (e.key === "Backspace" && !box.value && i > 0) {
        boxes[i - 1].focus();
        boxes[i - 1].value = "";
        boxes[i - 1].classList.remove("filled");
      }
    });
    box.addEventListener("paste", (e) => {
      e.preventDefault();
      const digits = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6);
      digits.split("").forEach((d, idx) => {
        if (boxes[idx]) {
          boxes[idx].value = d;
          boxes[idx].classList.add("filled");
        }
      });
      boxes[Math.min(digits.length, 5)].focus();
      if (digits.length === 6) verifyOtp();
    });
  });

  /* ---------- timers ---------- */
  let expiryTimer = null;
  let resendTimer = null;
  let resendLeft = 0;
  let expired = false;

  const timerText = document.getElementById("timer-text");
  const timerLine = document.getElementById("timer-line");
  const timerRing = document.getElementById("timer-ring");
  const resendBtn = document.getElementById("resend-btn");
  const resendCount = document.getElementById("resend-count");

  const stopTimers = () => {
    clearInterval(expiryTimer);
    clearInterval(resendTimer);
    expiryTimer = resendTimer = null;
  };

  const startTimers = (ttl = OTP_TTL) => {
    stopTimers();
    expired = false;

    let left = ttl;
    timerLine.classList.remove("expired");
    timerRing.classList.remove("expired");
    timerText.textContent = `Code expires in ${left}s`;

    expiryTimer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(expiryTimer);
        expired = true;
        timerLine.classList.add("expired");
        timerRing.classList.add("expired");
        timerText.textContent = "Code expired — resend below";
        return;
      }
      timerText.textContent = `Code expires in ${left}s`;
    }, 1000);

    resendLeft = RESEND_AFTER;
    resendBtn.disabled = true;
    resendCount.textContent = `(${resendLeft}s)`;

    resendTimer = setInterval(() => {
      resendLeft -= 1;
      if (resendLeft <= 0) {
        clearInterval(resendTimer);
        resendBtn.disabled = false;
        resendCount.textContent = "";
        return;
      }
      resendCount.textContent = `(${resendLeft}s)`;
    }, 1000);
  };

  /* ---------- STEP 1: send ---------- */
  const sendBtn = document.getElementById("send-btn");

  const sendCode = async () => {
    const emailInput = document.getElementById("fp-email");
    const email = emailInput.value.trim().toLowerCase();

    if (!emailInput.checkValidity()) {
      markInvalid(emailInput, true);
      showAlert("Please enter a valid email address.");
      return;
    }

    setLoading(sendBtn, true);
    try {
      const res = await api("/auth/forgot-password", {
        method: "POST",
        body: { email },
      });
      state.email = email;
      document.getElementById("masked-email").textContent = res.data.maskedEmail;
      clearBoxes();
      goToStep(2);
      startTimers(res.data.expiresIn || OTP_TTL);
      showAlert(res.message, "success");
      setTimeout(() => boxes[0].focus(), 250);
    } catch (err) {
      showAlert(err.message);
    } finally {
      setLoading(sendBtn, false);
    }
  };

  /* ---------- STEP 2: verify ---------- */
  const verifyBtn = document.getElementById("verify-btn");

  const verifyOtp = async () => {
    const code = otpValue();
    if (code.length !== 6) {
      showAlert("Enter the 6-digit code.");
      shakeOtp();
      return;
    }
    if (expired) {
      showAlert("Code expired — please resend a new one.");
      shakeOtp();
      return;
    }

    setLoading(verifyBtn, true);
    try {
      const res = await api("/auth/otp/verify", {
        method: "POST",
        body: { email: state.email, code, purpose: "reset" },
      });
      state.resetToken = res.data.resetToken || res.data.token;
      stopTimers();
      goToStep(3);
      setTimeout(() => document.getElementById("fp-password").focus(), 250);
    } catch (err) {
      showAlert(err.message);
      shakeOtp();
      if (err.status === 400 && /expired|resend/i.test(err.message)) {
        expired = true;
        clearInterval(expiryTimer);
        timerLine.classList.add("expired");
        timerRing.classList.add("expired");
        timerText.textContent = "Code expired — resend below";
      }
      clearBoxes();
      boxes[0].focus();
    } finally {
      setLoading(verifyBtn, false);
    }
  };

  /* ---------- resend / change email ---------- */
  resendBtn.addEventListener("click", async () => {
    if (resendBtn.disabled) return;
    resendBtn.disabled = true;
    try {
      const res = await api("/auth/forgot-password", {
        method: "POST",
        body: { email: state.email },
      });
      clearBoxes();
      startTimers(res.data.expiresIn || OTP_TTL);
      showAlert("New code sent!", "success");
      boxes[0].focus();
    } catch (err) {
      showAlert(err.message);
      resendBtn.disabled = false;
    }
  });

  document.getElementById("change-email").addEventListener("click", () => {
    stopTimers();
    clearBoxes();
    state.resetToken = "";
    goToStep(1);
    document.getElementById("fp-email").focus();
  });

  /* ---------- STEP 3: reset ---------- */
  const resetBtn = document.getElementById("reset-btn");

  const doReset = async () => {
    const pwd = document.getElementById("fp-password");
    const confirm = document.getElementById("fp-confirm");

    const pwdOk = pwd.value.length >= 6;
    const match = pwd.value === confirm.value;

    markInvalid(pwd, !pwdOk);
    markInvalid(confirm, !match);

    if (!pwdOk) {
      showAlert("Password must be at least 6 characters.");
      return;
    }
    if (!match) {
      showAlert("Passwords do not match.");
      return;
    }

    setLoading(resetBtn, true);
    try {
      await api("/auth/reset-password", {
        method: "POST",
        body: { resetToken: state.resetToken, password: pwd.value },
      });
      showAlert("Password updated! Redirecting to login…", "success");
      setTimeout(() => (window.location.href = "/"), 900);
    } catch (err) {
      showAlert(err.message);
      if (err.status === 401) {
        // token expire → step 1 par wapas
        goToStep(1);
        document.getElementById("fp-email").value = state.email;
      }
      setLoading(resetBtn, false);
    }
  };

  /* ---------- submit routing ---------- */
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    hideAlert();
    if (state.step === 1) sendCode();
    else if (state.step === 2) verifyOtp();
    else doReset();
  });
})();
