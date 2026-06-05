// ===== Firebase 설정 =====
const firebaseConfig = {
  apiKey: "AIzaSyDhrnlB00EQ1grDfHd1JIMG2Ru93BKQC10",
  authDomain: "yjbehind-e9a48.firebaseapp.com",
  projectId: "yjbehind-e9a48",
  databaseURL: "https://yjbehind-e9a48-default-rtdb.asia-southeast1.firebasedatabase.app/",
  storageBucket: "yjbehind-e9a48.firebasestorage.app",
  messagingSenderId: "876017169392",
  appId: "1:876017169392:web:2ae071a280bcf469f56335"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();
const storage = firebase.storage();

// ===== 전역 상태 =====
let base64Img = "";
let pendingDeleteInfo = null; // { type: 'post'|'comment', postId, commentId? }

// ===== DOM 참조 =====
const menuBtn = document.getElementById("menuBtn");
const drawer = document.getElementById("drawer");
const drawerOverlay = document.getElementById("drawerOverlay");
const drawerClose = document.getElementById("drawerClose");

const nicknameEl = document.getElementById("nickname");
const deletePasswordEl = document.getElementById("deletePassword");
const postContentEl = document.getElementById("postContent");
const imageInputEl = document.getElementById("imageInput");
const imagePreviewWrap = document.getElementById("imagePreviewWrap");
const imagePreview = document.getElementById("imagePreview");
const removeImgBtn = document.getElementById("removeImgBtn");
const postBtn = document.getElementById("postBtn");
const postList = document.getElementById("postList");

// ===== 드로어 메뉴 =====
menuBtn.addEventListener("click", () => {
  drawer.classList.add("open");
  drawerOverlay.classList.add("active");
  document.body.style.overflow = "hidden";
});

function closeDrawer() {
  drawer.classList.remove("open");
  drawerOverlay.classList.remove("active");
  document.body.style.overflow = "";
}

drawerClose.addEventListener("click", closeDrawer);
drawerOverlay.addEventListener("click", closeDrawer);

// ===== 이미지 첨부 =====
imageInputEl.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  if (file.size > 5 * 1024 * 1024) {
    showToast("이미지 크기는 5MB 이하만 가능합니다.");
    imageInputEl.value = "";
    return;
  }

  const reader = new FileReader();
  reader.onload = (ev) => {
    base64Img = ev.target.result;
    imagePreview.src = base64Img;
    imagePreviewWrap.style.display = "block";
  };
  reader.readAsDataURL(file);
});

removeImgBtn.addEventListener("click", () => {
  base64Img = "";
  imagePreview.src = "";
  imagePreviewWrap.style.display = "none";
  imageInputEl.value = "";
});

// ===== 게시글 작성 =====
postBtn.addEventListener("click", submitPost);

async function submitPost() {
  const nickname = nicknameEl.value.trim();
  const password = deletePasswordEl.value.trim();
  const content = postContentEl.value.trim();

  if (!nickname) { showToast("닉네임을 입력해주세요."); nicknameEl.focus(); return; }
  if (!password) { showToast("삭제용 비밀번호를 입력해주세요."); deletePasswordEl.focus(); return; }
  if (!content && !base64Img) { showToast("내용을 입력해주세요."); postContentEl.focus(); return; }

  postBtn.disabled = true;
  postBtn.textContent = "게시 중...";

  try {
    const postData = {
      nickname,
      password: hashSimple(password),
      content,
      image: base64Img || "",
      timestamp: firebase.database.ServerValue.TIMESTAMP
    };

    await db.ref("posts").push(postData);

    // 초기화
    nicknameEl.value = "";
    deletePasswordEl.value = "";
    postContentEl.value = "";
    base64Img = "";
    imagePreview.src = "";
    imagePreviewWrap.style.display = "none";
    imageInputEl.value = "";

    showToast("게시글이 등록되었습니다!");
  } catch (err) {
    console.error(err);
    showToast("게시 중 오류가 발생했습니다.");
  } finally {
    postBtn.disabled = false;
    postBtn.textContent = "Post";
  }
}

// ===== 게시글 목록 실시간 로드 =====
db.ref("posts").orderByChild("timestamp").on("value", (snapshot) => {
  const posts = [];
  snapshot.forEach((child) => {
    posts.push({ id: child.key, ...child.val() });
  });
  posts.reverse(); // 최신순
  renderPosts(posts);
});

function renderPosts(posts) {
  if (posts.length === 0) {
    postList.innerHTML = '<div class="empty-msg">아직 게시글이 없습니다. 첫 번째 소식을 공유해보세요!</div>';
    return;
  }

  postList.innerHTML = "";
  posts.forEach((post) => {
    const card = createPostCard(post);
    postList.appendChild(card);
  });
}

function createPostCard(post) {
  const card = document.createElement("div");
  card.className = "post-card";
  card.dataset.postId = post.id;

  const timeStr = post.timestamp ? formatTime(post.timestamp) : "";
  const isLong = post.content && post.content.length > 150;

  card.innerHTML = `
    <div class="post-header">
      <div>
        <span class="post-nickname">${escHtml(post.nickname || "익명")}</span>
        <span class="post-time">${timeStr}</span>
      </div>
      <button class="post-delete-btn" data-post-id="${post.id}">삭제</button>
    </div>
    <div class="post-body">
      <div class="post-text${isLong ? ' collapsed' : ''}" id="text-${post.id}">${escHtml(post.content || "")}</div>
      ${isLong ? `<button class="more-btn" data-post-id="${post.id}">더보기...</button>` : ""}
      ${post.image ? `<img class="post-image" src="${post.image}" alt="첨부 이미지" loading="lazy" />` : ""}
    </div>
    <div class="comment-section" id="comments-${post.id}">
      <div class="comment-list" id="comment-list-${post.id}">
        <div class="loading-msg" style="padding:8px 0;font-size:12px;">댓글 로딩 중...</div>
      </div>
      <div class="comment-form">
        <input type="text" class="comment-input" placeholder="닉" maxlength="10" data-role="cnick" />
        <input type="text" class="comment-input" placeholder="댓글" maxlength="200" data-role="ctext" />
        <input type="password" class="comment-pw-input" placeholder="비번" maxlength="20" data-role="cpw" />
        <button class="comment-submit-btn" data-post-id="${post.id}">ok</button>
      </div>
    </div>
  `;

  // 더보기 버튼
  const moreBtn = card.querySelector(".more-btn");
  if (moreBtn) {
    moreBtn.addEventListener("click", () => {
      const textEl = card.querySelector(`#text-${post.id}`);
      if (textEl.classList.contains("collapsed")) {
        textEl.classList.remove("collapsed");
        moreBtn.textContent = "접기";
      } else {
        textEl.classList.add("collapsed");
        moreBtn.textContent = "더보기...";
      }
    });
  }

  // 게시글 삭제 버튼
  card.querySelector(".post-delete-btn").addEventListener("click", () => {
    openDeleteModal("post", post.id);
  });

  // 댓글 제출 버튼
  card.querySelector(".comment-submit-btn").addEventListener("click", () => {
    submitComment(post.id, card);
  });

  // 댓글 입력창 엔터키
  card.querySelectorAll(".comment-input, .comment-pw-input").forEach((inp) => {
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") submitComment(post.id, card);
    });
  });

  // 댓글 실시간 로드
  loadComments(post.id);

  return card;
}

// ===== 댓글 로드 =====
function loadComments(postId) {
  db.ref(`comments/${postId}`).orderByChild("timestamp").on("value", (snapshot) => {
    const comments = [];
    snapshot.forEach((child) => {
      comments.push({ id: child.key, ...child.val() });
    });
    renderComments(postId, comments);
  });
}

function renderComments(postId, comments) {
  const listEl = document.getElementById(`comment-list-${postId}`);
  if (!listEl) return;

  if (comments.length === 0) {
    listEl.innerHTML = "";
    return;
  }

  listEl.innerHTML = "";
  comments.forEach((c) => {
    const item = document.createElement("div");
    item.className = "comment-item";
    item.innerHTML = `
      <span class="comment-nick">${escHtml(c.nickname || "익명")}</span>
      <span class="comment-text">${escHtml(c.text || "")}</span>
      <button class="comment-delete-btn" data-post-id="${postId}" data-comment-id="${c.id}" title="삭제">✕</button>
    `;
    item.querySelector(".comment-delete-btn").addEventListener("click", () => {
      openDeleteModal("comment", postId, c.id);
    });
    listEl.appendChild(item);
  });
}

// ===== 댓글 작성 =====
async function submitComment(postId, card) {
  const nickInput = card.querySelector('[data-role="cnick"]');
  const textInput = card.querySelector('[data-role="ctext"]');
  const pwInput = card.querySelector('[data-role="cpw"]');

  const nickname = nickInput.value.trim();
  const text = textInput.value.trim();
  const password = pwInput.value.trim();

  if (!nickname) { showToast("닉네임을 입력해주세요."); nickInput.focus(); return; }
  if (!text) { showToast("댓글 내용을 입력해주세요."); textInput.focus(); return; }
  if (!password) { showToast("비밀번호를 입력해주세요."); pwInput.focus(); return; }

  try {
    await db.ref(`comments/${postId}`).push({
      nickname,
      text,
      password: hashSimple(password),
      timestamp: firebase.database.ServerValue.TIMESTAMP
    });
    nickInput.value = "";
    textInput.value = "";
    pwInput.value = "";
  } catch (err) {
    console.error(err);
    showToast("댓글 등록 중 오류가 발생했습니다.");
  }
}

// ===== 삭제 모달 =====
const modalOverlay = document.createElement("div");
modalOverlay.className = "modal-overlay";
modalOverlay.innerHTML = `
  <div class="modal">
    <h3 id="modalTitle">삭제 확인</h3>
    <p id="modalDesc">비밀번호를 입력하면 삭제됩니다.</p>
    <input type="password" class="modal-input" id="modalPwInput" placeholder="비밀번호 입력" maxlength="20" />
    <div class="modal-btns">
      <button class="modal-cancel-btn" id="modalCancelBtn">취소</button>
      <button class="modal-confirm-btn" id="modalConfirmBtn">삭제</button>
    </div>
  </div>
`;
document.body.appendChild(modalOverlay);

const modalPwInput = document.getElementById("modalPwInput");
const modalCancelBtn = document.getElementById("modalCancelBtn");
const modalConfirmBtn = document.getElementById("modalConfirmBtn");

function openDeleteModal(type, postId, commentId) {
  pendingDeleteInfo = { type, postId, commentId };
  const title = document.getElementById("modalTitle");
  title.textContent = type === "post" ? "게시글 삭제" : "댓글 삭제";
  modalPwInput.value = "";
  modalOverlay.classList.add("active");
  setTimeout(() => modalPwInput.focus(), 100);
}

function closeDeleteModal() {
  modalOverlay.classList.remove("active");
  pendingDeleteInfo = null;
  modalPwInput.value = "";
}

modalCancelBtn.addEventListener("click", closeDeleteModal);
modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) closeDeleteModal();
});

modalPwInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") confirmDelete();
});

modalConfirmBtn.addEventListener("click", confirmDelete);

async function confirmDelete() {
  if (!pendingDeleteInfo) return;
  const pw = modalPwInput.value.trim();
  if (!pw) { showToast("비밀번호를 입력해주세요."); return; }

  const { type, postId, commentId } = pendingDeleteInfo;
  const hashedPw = hashSimple(pw);

  try {
    if (type === "post") {
      const snap = await db.ref(`posts/${postId}/password`).once("value");
      if (snap.val() !== hashedPw) { showToast("비밀번호가 틀렸습니다."); return; }
      await db.ref(`posts/${postId}`).remove();
      await db.ref(`comments/${postId}`).remove();
      showToast("게시글이 삭제되었습니다.");
    } else {
      const snap = await db.ref(`comments/${postId}/${commentId}/password`).once("value");
      if (snap.val() !== hashedPw) { showToast("비밀번호가 틀렸습니다."); return; }
      await db.ref(`comments/${postId}/${commentId}`).remove();
      showToast("댓글이 삭제되었습니다.");
    }
    closeDeleteModal();
  } catch (err) {
    console.error(err);
    showToast("삭제 중 오류가 발생했습니다.");
  }
}

// ===== 유틸 함수 =====

// 간단한 해시 (보안용이 아닌 비교용)
function hashSimple(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash.toString(16);
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatTime(ts) {
  const now = Date.now();
  const diff = now - ts;
  const min = Math.floor(diff / 60000);
  const hour = Math.floor(diff / 3600000);
  const day = Math.floor(diff / 86400000);

  if (min < 1) return "방금 전";
  if (min < 60) return `${min}분 전`;
  if (hour < 24) return `${hour}시간 전`;
  if (day < 7) return `${day}일 전`;

  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

let toastTimer = null;
function showToast(msg) {
  let toast = document.querySelector(".toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "toast";
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add("show");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2500);
}
