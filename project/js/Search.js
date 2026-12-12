import { db, auth } from "./firebase.js";

import {
    collection, getDocs, addDoc, doc,
    updateDoc, deleteDoc, serverTimestamp, query, where
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import {
    onAuthStateChanged, createUserWithEmailAndPassword,
    signInWithEmailAndPassword, signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// Information used throughout the page.
let songs = null;        // Songs have not loaded yet.
let currentUser = null;  // No user is signed in yet.
let editingId = null;   // No song is being edited.
let busy = false;       // Prevent duplicate submissions.

// Find the HTML elements.
const songForm = document.querySelector("#song-form");
const accountForm = document.querySelector("#account-form");
const songMessage = document.querySelector("#song-message");
const accountMessage = document.querySelector("#account-message");
const searchInput = document.querySelector("#search-input");
const results = document.querySelector("#song-results");
const resultCount = document.querySelector("#result-count");
const ratingFilter = document.querySelector("#rating-filter");

const fields = [
    "title", "artist", "album", "genre", "rating", "review"
];

// Check whether a song belongs to the signed-in user.
function isOwner(song) {
    return currentUser !== null
        && song.ownerUid === currentUser.uid;
}

// Disable controls while saving, deleting, or signing in.
function setBusy(value) {
    busy = value;

    for (const control of songForm.elements) {
        control.disabled = busy || !currentUser;
    }

    document.querySelector("#add-song").disabled =
        busy || !currentUser || editingId !== null;

    document.querySelector("#save-changes").disabled =
        busy || !currentUser || editingId === null;

    for (const control of accountForm.elements) {
        control.disabled = busy;
    }

    document.querySelector("#guest-mode").disabled = busy;

    for (const button of results.querySelectorAll("button")) {
        button.disabled = busy;
    }
}

// Retrieve only the signed-in user's songs.
async function loadSongs() {
    if (!currentUser) {
        songs = [];
        results.replaceChildren();
        resultCount.textContent = "Sign in to view your songs.";
        showStatistics();
        return;
    }

    const userId = currentUser.uid;
    resultCount.textContent = "Loading your songs...";

    try {
        const songQuery = query(
            collection(db, "songs"),
            where("ownerUid", "==", userId)
        );

        const saved = await getDocs(songQuery);

        // Ignore an old request after signing out or changing accounts.
        if (currentUser?.uid !== userId) return;

        songs = [];

        for (const songDocument of saved.docs) {
            const song = songDocument.data();
            song.id = songDocument.id;
            songs.push(song);
        }

        displaySongs();
        showStatistics();
    } catch (error) {
        if (currentUser?.uid !== userId) return;

        songs = null;
        results.replaceChildren();

        resultCount.textContent =
            "Could not load your songs. Check your connection and permissions.";

        document.querySelector("#my-stats").textContent =
            "Statistics unavailable.";

        console.error(error);
    }
}

// Build table rows for songs matching the search and rating filter.
function displaySongs() {
    results.replaceChildren();

    if (!currentUser) {
        resultCount.textContent = "Sign in to view your songs.";
        return;
    }

    if (songs === null) {
        resultCount.textContent = "Loading your songs...";
        return;
    }

    const search = searchInput.value.trim().toLowerCase();
    let count = 0;

    for (const song of songs) {
        const text =
            `${song.title} ${song.artist} ${song.genre}`.toLowerCase();

        if (!text.includes(search)) continue;

        if (ratingFilter.value !== "") {
            if (!Number.isInteger(song.rating)) continue;
            if (song.rating < Number(ratingFilter.value)) continue;
        }

        const row = document.createElement("tr");

        const values = [
            song.title,
            song.artist,
            song.album || "Not provided",
            song.genre,
            song.rating == null ? "Not rated" : `${song.rating}/5`
        ];

        for (const value of values) {
            const cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);
        }

        const actions = document.createElement("td");
        const link = document.createElement("a");

        link.href =
            `MoreSongInfo.html?id=${encodeURIComponent(song.id)}`;

        link.textContent = "More details";
        actions.appendChild(link);

        if (isOwner(song)) {
            const edit = document.createElement("button");
            edit.type = "button";
            edit.textContent = "Edit";
            edit.setAttribute("aria-label", `Edit ${song.title}`);
            edit.addEventListener("click", () => editSong(song));

            const remove = document.createElement("button");
            remove.type = "button";
            remove.textContent = "Delete";
            remove.setAttribute("aria-label", `Delete ${song.title}`);
            remove.addEventListener("click", () => removeSong(song));

            actions.append(edit, remove);
        }

        row.appendChild(actions);
        results.appendChild(row);
        count++;
    }

    resultCount.textContent =
        count === 0 ? "No songs found." : `${count} songs found.`;

    setBusy(busy);
}

// Calculate the song count, average rating, and highest-rated songs.
function summaryText(records) {
    let total = 0;
    let rated = 0;
    let highest = 0;
    let best = [];

    for (const song of records) {
        if (!Number.isInteger(song.rating)
            || song.rating < 1
            || song.rating > 5) {
            continue;
        }

        total += song.rating;
        rated++;

        if (song.rating > highest) {
            highest = song.rating;
            best = [`${song.title} — ${song.artist}`];
        } else if (song.rating === highest) {
            best.push(`${song.title} — ${song.artist}`);
        }
    }

    const average = rated === 0
        ? "Not rated yet"
        : `${(total / rated).toFixed(1)}/5`;

    const top = rated === 0
        ? "Not rated yet"
        : `${best.join("; ")} (${highest}/5)`;

    return `Total songs: ${records.length}. Average rating: ${average}. Highest-rated: ${top}.`;
}

// Show statistics for the current user's library.
function showStatistics() {
    const stats = document.querySelector("#my-stats");

    if (!currentUser) {
        stats.textContent = "Sign in to see your statistics.";
    } else if (songs === null) {
        stats.textContent = "Loading statistics...";
    } else {
        stats.textContent = summaryText(songs);
    }
}

// Add Song and Save Changes use this same function.
async function saveSong(event) {
    event.preventDefault();

    if (busy || !currentUser) return;
    if (!songForm.reportValidity()) return;

    const song = {};

    for (const name of fields) {
        song[name] = document.getElementById(name).value.trim();
    }

    if (!song.title || !song.artist || !song.genre) {
        songMessage.textContent =
            "Please enter a title, artist, and genre (not just spaces).";
        return;
    }

    song.rating = song.rating === "" ? null : Number(song.rating);

    if (song.rating !== null
        && (!Number.isInteger(song.rating)
            || song.rating < 1
            || song.rating > 5)) {

        songMessage.textContent =
            "Enter a whole-number rating from 1 to 5, or leave it blank.";
        return;
    }

    const editing = editingId !== null;

    setBusy(true);
    songMessage.textContent = "Saving song...";

    try {
        song.updatedAt = serverTimestamp();

        if (editing) {
            await updateDoc(doc(db, "songs", editingId), song);
        } else {
            song.ownerUid = currentUser.uid;
            song.createdAt = serverTimestamp();

            await addDoc(collection(db, "songs"), song);
        }

        songForm.reset();

        songMessage.textContent =
            editing ? "Changes saved." : "Song added successfully.";

        await loadSongs();
    } catch (error) {
        songMessage.textContent =
            "Could not save the song. Your entries have been kept. Check your connection and permissions.";

        console.error(error);
    } finally {
        setBusy(false);
    }
}

// Fill the form with an existing song's information.
function editSong(song) {
    if (busy || !isOwner(song)) return;

    editingId = song.id;

    for (const name of fields) {
        document.getElementById(name).value = song[name] ?? "";
    }

    document.querySelector("#form-heading").textContent =
        "Edit a Song";

    songMessage.textContent =
        `Editing ${song.title}. Select Save Changes when finished.`;

    setBusy(busy);
    document.querySelector("#title").focus();
}

// Ask for confirmation and delete the selected song.
async function removeSong(song) {
    if (busy || !isOwner(song)) return;

    if (!confirm(`Delete "${song.title}" from your collection?`)) {
        return;
    }

    setBusy(true);
    songMessage.textContent = "Deleting song...";

    try {
        await deleteDoc(doc(db, "songs", song.id));

        if (editingId === song.id) {
            songForm.reset();
        }

        songMessage.textContent = "Song deleted.";
        await loadSongs();
    } catch (error) {
        songMessage.textContent =
            "Could not delete the song. Check your connection and permissions.";

        console.error(error);
    } finally {
        setBusy(false);
    }
}

// Sign in or create an account.
accountForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (busy || !accountForm.reportValidity()) return;

    const email = document.querySelector("#email").value.trim();
    const password = document.querySelector("#password").value;

    setBusy(true);
    accountMessage.textContent = "Connecting...";

    try {
        if (event.submitter?.id === "create-account") {
            await createUserWithEmailAndPassword(auth, email, password);
        } else {
            await signInWithEmailAndPassword(auth, email, password);
        }

        accountForm.reset();
        accountMessage.textContent = "Signed in.";
    } catch (error) {
        accountMessage.textContent =
            `Could not sign in or create an account (${error.code}).`;

        console.error(error);
    } finally {
        setBusy(false);
    }
});

// Sign out of the account.
document.querySelector("#guest-mode")
    .addEventListener("click", async function () {
        if (busy) return;

        setBusy(true);

        try {
            await signOut(auth);
            accountForm.reset();

            accountMessage.textContent =
                "Signed out. Sign in to view your songs.";
        } catch (error) {
            accountMessage.textContent =
                "Could not sign out. Please try again.";

            console.error(error);
        } finally {
            setBusy(false);
        }
    });

// Clear the previous library whenever the account changes.
onAuthStateChanged(auth, function (user) {
    currentUser = user;
    songs = user ? null : [];

    results.replaceChildren();
    songForm.reset();

    searchInput.value = "";
    ratingFilter.value = "";
    accountMessage.textContent = "";

    accountForm.hidden = user !== null;

    const status = document.querySelector("#account-status");

    status.textContent = user
        ? `Signed in as ${user.email}`
        : "Sign in to view and manage your songs.";

    status.classList.toggle("signed-in", user !== null);

    document.querySelector("#guest-mode").hidden = user === null;

    setBusy(busy);
    displaySongs();
    showStatistics();

    if (user) loadSongs();
});

// Connect the song form and buttons.
songForm.addEventListener("submit", saveSong);

document.querySelector("#save-changes")
    .addEventListener("click", saveSong);

// Clear also cancels editing.
songForm.addEventListener("reset", function () {
    editingId = null;

    document.querySelector("#form-heading").textContent =
        "Add a Song";

    songMessage.textContent = "";
    setBusy(busy);
});

// Search without reloading the page.
document.querySelector("#song-search")
    .addEventListener("submit", function (event) {
        event.preventDefault();
        displaySongs();
    });

searchInput.addEventListener("input", displaySongs);
ratingFilter.addEventListener("change", displaySongs);

// Retrieve the saved songs again.
document.querySelector("#refresh-songs")
    .addEventListener("click", loadSongs);

// Wait for Firebase Authentication before loading songs.
setBusy(false);
