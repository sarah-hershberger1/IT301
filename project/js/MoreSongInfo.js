import { db, auth } from "./firebase.js";

import { doc, getDoc } from
    "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import { onAuthStateChanged } from
    "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const message = document.querySelector("#details-message");
const list = document.querySelector("#song-details");
const section = document.querySelector("#saved-details");
const title = document.querySelector("#details-title");

const songId = new URLSearchParams(window.location.search).get("id");

function dateText(value) {
    return value && typeof value.toDate === "function"
        ? value.toDate().toLocaleString()
        : "Not recorded";
}

async function loadDetails(user) {
    list.replaceChildren();
    section.hidden = true;
    title.textContent = "Song Details";

    if (!user) {
        message.textContent =
            "Sign in on the Search page to view your song details.";
        return;
    }

    if (!songId || songId.includes("/")) {
        message.textContent =
            "Choose More details beside a song in your library.";
        return;
    }

    message.textContent = "Loading song...";

    try {
        const saved = await getDoc(doc(db, "songs", songId));

        // Ignore an old request if the account changed.
        if (auth.currentUser?.uid !== user.uid) return;

        if (!saved.exists()) {
            message.textContent = "This song was not found.";
            return;
        }

        const song = saved.data();

        if (song.ownerUid !== user.uid) {
            message.textContent =
                "This song is not available to this account.";
            return;
        }

        title.textContent = song.title;

        const rating = Number.isInteger(song.rating)
            && song.rating >= 1 && song.rating <= 5
            ? `${song.rating}/5`
            : "Not rated";

        const fields = [
            ["Artist", song.artist],
            ["Album", song.album || "Not provided"],
            ["Genre", song.genre],
            ["Rating", rating],
            ["Review", song.review || "No review yet"],
            ["Added", dateText(song.createdAt)],
            ["Updated", dateText(song.updatedAt)]
        ];

        // Create a table row for each piece of song information.
        for (const [label, value] of fields) {
            const row = document.createElement("tr");
            const heading = document.createElement("th");
            const cell = document.createElement("td");

            heading.scope = "row";
            heading.textContent = label;
            cell.textContent = value;

            row.appendChild(heading);
            row.appendChild(cell);
            list.appendChild(row);
        }

        section.hidden = false;
        message.textContent = "";
    } catch (error) {
        if (auth.currentUser?.uid !== user.uid) return;

        message.textContent =
            "Could not load this song. Check your connection and make sure it belongs to your account.";

        console.error(error);
    }
}

onAuthStateChanged(auth, loadDetails);
