import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyD0XrgO20aVMqZvyd8Yqvq-dhPZPstFG1A",
  authDomain: "scarface-ev.firebaseapp.com",
  projectId: "scarface-ev",
  storageBucket: "scarface-ev.firebasestorage.app",
  messagingSenderId: "166258584113",
  appId: "1:166258584113:web:333a8288afec4d20ef4310",
  measurementId: "G-LJC56KN29M"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

export default app;