// Firebase configuration (dùng chung project với web/mobile CinePhim)
const firebaseConfig = {
    apiKey: "AIzaSyA0lOPK7ngRqblR6osPdUyGeoH9uUEQNo8",
    authDomain: "discordwebhooks-c3158.firebaseapp.com",
    projectId: "discordwebhooks-c3158",
    storageBucket: "discordwebhooks-c3158.firebasestorage.app",
    messagingSenderId: "75120159974",
    appId: "1:75120159974:web:bd9bee21fd8639b25d9f27",
    measurementId: "G-H06TGKVTP8"
};

try {
    if (window.firebase && firebase.apps && !firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
    }
} catch (err) {
    console.warn('Không khởi tạo được Firebase:', err);
}
