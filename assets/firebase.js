/* وصلها — Firebase (Auth + Firestore) */
window.FS_CONFIG = {
  apiKey: "AIzaSyACPVI1XOtp4ZjNFMk1T7gtK7hMOs2sFd8",
  authDomain: "wasalha-beaf7.firebaseapp.com",
  projectId: "wasalha-beaf7",
  storageBucket: "wasalha-beaf7.firebasestorage.app",
  messagingSenderId: "562376586725",
  appId: "1:562376586725:web:8d6912bb23009e4385eb0c"
};

(function () {
  function load(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s);
    });
  }
  window.FSReady = load('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js')
    .then(function () { return load('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js'); })
    .then(function () {
      if (!window.firebase || window.FS_CONFIG.apiKey === 'PENDING') return null;
      firebase.initializeApp(window.FS_CONFIG);
      window.FSAuth = firebase.auth();
      window.FSDB = firebase.firestore ? firebase.firestore() : null;
      return window.FSAuth;
    })
    .catch(function () { return null; });
})();
