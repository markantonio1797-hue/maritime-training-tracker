
const DB_NAME = "MaritimeTrainingDB";
const STORE_NAME = "trainings";
const HISTORY_STORE = "renewalHistory";

let db;

const form = document.getElementById("trainingForm");
const trainingList = document.getElementById("trainingList");
const searchInput = document.getElementById("searchInput");
const statusFilter = document.getElementById("statusFilter");
const cancelEdit = document.getElementById("cancelEdit");
const certificateFile = document.getElementById("certificateFile");
const renewalHistory = document.getElementById("renewalHistory");

const openRequest = indexedDB.open(DB_NAME, 2);

openRequest.onupgradeneeded = function (event) {
    const database = event.target.result;

    if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, {
            keyPath: "id",
            autoIncrement: true
        });
    }

    if (!database.objectStoreNames.contains(HISTORY_STORE)) {
        database.createObjectStore(HISTORY_STORE, {
            keyPath: "id",
            autoIncrement: true
        });
    }
};

openRequest.onsuccess = function (event) {
    db = event.target.result;
    displayTrainings();
    displayRenewalHistory();
};

openRequest.onerror = function () {
    alert("Unable to open database.");
};

function getStatus(expirationDate) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const expiry = new Date(expirationDate + "T00:00:00");
    const daysLeft = Math.ceil(
        (expiry - today) / (1000 * 60 * 60 * 24)
    );

    if (daysLeft < 0) return "Expired";
    if (daysLeft <= 90) return "Expiring Soon";
    return "Valid";
}

function getAllTrainings(callback) {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).getAll();

    request.onsuccess = function () {
        callback(request.result);
    };
}

function getAllHistory(callback) {
    const transaction = db.transaction(HISTORY_STORE, "readonly");
    const request = transaction.objectStore(HISTORY_STORE).getAll();

    request.onsuccess = function () {
        callback(request.result);
    };
}

form.addEventListener("submit", function (event) {
    event.preventDefault();

    const idValue = document.getElementById("trainingId").value;
    const selectedFile = certificateFile.files[0];

    if (selectedFile) {
        const isAllowed =
            selectedFile.type === "application/pdf" ||
            selectedFile.type.startsWith("image/");

        if (!isAllowed) {
            alert("Please select a PDF or image file.");
            return;
        }

        if (selectedFile.size > 10 * 1024 * 1024) {
            alert("Maximum certificate file size is 10 MB.");
            return;
        }
    }

    const record = {
        trainingName: document.getElementById("trainingName").value.trim(),
        category: document.getElementById("category").value.trim(),
        center: document.getElementById("center").value.trim(),
        certificateNumber: document.getElementById("certificateNumber").value.trim(),
        issueDate: document.getElementById("issueDate").value,
        expirationDate: document.getElementById("expirationDate").value
    };

    if (!record.trainingName || !record.expirationDate) {
        alert("Please complete the required fields.");
        return;
    }

    getAllTrainings(function (trainings) {
        const previousRecord = idValue
            ? trainings.find(item => item.id === Number(idValue))
            : null;

        if (previousRecord) {
            record.id = previousRecord.id;
            record.certificateFile = previousRecord.certificateFile || null;
            record.fileName = previousRecord.fileName || "";
            record.fileType = previousRecord.fileType || "";
        }

        if (selectedFile) {
            record.certificateFile = selectedFile;
            record.fileName = selectedFile.name;
            record.fileType = selectedFile.type;
        }

        const transaction = db.transaction(
            [STORE_NAME, HISTORY_STORE],
            "readwrite"
        );

        const trainingStore = transaction.objectStore(STORE_NAME);
        const historyStore = transaction.objectStore(HISTORY_STORE);

        if (previousRecord &&
            previousRecord.expirationDate !== record.expirationDate) {

            historyStore.add({
                trainingId: record.id,
                trainingName: record.trainingName,
                previousExpiry: previousRecord.expirationDate,
                newExpiry: record.expirationDate,
                renewalDate: new Date().toISOString().slice(0, 10)
            });
        }

        if (idValue) {
            trainingStore.put(record);
        } else {
            trainingStore.add(record);
        }

        transaction.oncomplete = function () {
            resetForm();
            displayTrainings();
            displayRenewalHistory();

            alert(idValue
                ? "Training updated successfully!"
                : "Training saved successfully!");
        };

        transaction.onerror = function () {
            alert("Unable to save training record.");
        };
    });
});


function updateCertificateOverview(trainings) {
    const total = trainings.length;

    let valid = 0;
    let expiring = 0;
    let expired = 0;

    trainings.forEach(function (training) {
        const status = getStatus(training.expirationDate);

        if (status === "Valid") valid++;
        else if (status === "Expiring Soon") expiring++;
        else if (status === "Expired") expired++;
    });

    function updateProgress(name, count) {
        const percent = total === 0
            ? 0
            : Math.round((count / total) * 100);

        document.getElementById(name + "Percent").textContent =
            percent + "%";

        document.getElementById(name + "Progress").style.width =
            percent + "%";
    }

    updateProgress("valid", valid);
    updateProgress("expiring", expiring);
    updateProgress("expired", expired);
}


function displayUpcomingExpiry(trainings) {
    const container =
        document.getElementById("upcomingExpiryList");

    container.innerHTML = "";

    const upcoming = trainings
        .filter(function (training) {
            return getStatus(training.expirationDate) === "Expiring Soon";
        })
        .sort(function (a, b) {
            return new Date(a.expirationDate) -
                   new Date(b.expirationDate);
        });

    if (upcoming.length === 0) {
        container.innerHTML =
            '<p class="empty-message">No upcoming certificate expiry.</p>';
        return;
    }

    upcoming.forEach(function (training) {
        const item = document.createElement("div");
        item.className = "upcoming-item";

        const title = document.createElement("h3");
        title.textContent =
            training.trainingName || "Unnamed Training";

        const date = document.createElement("p");
        date.textContent =
            "Expiration Date: " + training.expirationDate;

        const days = document.createElement("p");
        days.className = "days-left";

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const expiry = new Date(training.expirationDate + "T00:00:00");
        const daysLeft = Math.ceil(
            (expiry - today) / (1000 * 60 * 60 * 24)
        );

        days.textContent = daysLeft + " days remaining";

        item.appendChild(title);
        item.appendChild(date);
        item.appendChild(days);

        container.appendChild(item);
    });
}



function displayTrainings() {
    if (!db) return;

    getAllTrainings(function (trainings) {
        trainingList.innerHTML = "";

        const searchText = searchInput.value.toLowerCase().trim();
        const selectedStatus = statusFilter.value;

        let valid = 0;
        let expiring = 0;
        let expired = 0;

        trainings.forEach(function (training) {
            const status = getStatus(training.expirationDate);

            if (status === "Valid") valid++;
            if (status === "Expiring Soon") expiring++;
            if (status === "Expired") expired++;
        });

        document.getElementById("totalCount").textContent = trainings.length;
        document.getElementById("validCount").textContent = valid;
        document.getElementById("expiringCount").textContent = expiring;
        document.getElementById("expiredCount").textContent = expired;
        
        updateCertificateOverview(trainings);
        displayUpcomingExpiry(trainings);


        const filtered = trainings.filter(function (training) {
            const status = getStatus(training.expirationDate);

            const searchMatch =
                (training.trainingName || "").toLowerCase().includes(searchText) ||
                (training.certificateNumber || "").toLowerCase().includes(searchText) ||
                (training.category || "").toLowerCase().includes(searchText);

            const statusMatch =
                selectedStatus === "All" || status === selectedStatus;

            return searchMatch && statusMatch;
        });

        if (filtered.length === 0) {
            trainingList.innerHTML =
                '<p class="empty-message">No matching training records found.</p>';
            return;
        }

        filtered.forEach(function (training) {
            const status = getStatus(training.expirationDate);

            const card = document.createElement("div");
            card.className = "training-card";

            const title = document.createElement("h3");
            title.textContent = training.trainingName || "Unnamed Training";
            card.appendChild(title);

            const details = [
                ["Category", training.category],
                ["Training Center", training.center],
                ["Certificate No.", training.certificateNumber],
                ["Issue Date", training.issueDate],
                ["Expiration Date", training.expirationDate]
            ];

            details.forEach(function (detail) {
                const p = document.createElement("p");
                p.textContent = detail[0] + ": " + (detail[1] || "-");
                card.appendChild(p);
            });

            const badge = document.createElement("span");
            badge.className = "status";

            if (status === "Valid") {
                badge.classList.add("status-valid");
            } else if (status === "Expiring Soon") {
                badge.classList.add("status-expiring");
            } else {
                badge.classList.add("status-expired");
            }

            badge.textContent = status;
            card.appendChild(badge);

            if (training.certificateFile) {
                const viewLink = document.createElement("a");
                viewLink.className = "certificate-link";
                viewLink.href = URL.createObjectURL(training.certificateFile);
                viewLink.target = "_blank";
                viewLink.rel = "noopener";
                viewLink.textContent =
                    "View Certificate: " + (training.fileName || "Open file");

                card.appendChild(document.createElement("br"));
                card.appendChild(viewLink);
            }

            const editButton = document.createElement("button");
            editButton.className = "edit-button";
            editButton.textContent = "Edit";

            editButton.addEventListener("click", function () {
                editTraining(training.id);
            });

            card.appendChild(editButton);

            const deleteButton = document.createElement("button");
            deleteButton.className = "delete-button";
            deleteButton.textContent = "Delete";

            deleteButton.addEventListener("click", function () {
                deleteTraining(training.id);
            });

            card.appendChild(deleteButton);
            trainingList.appendChild(card);
        });
    });
}

function editTraining(id) {
    getAllTrainings(function (trainings) {
        const training = trainings.find(item => item.id === id);

        if (!training) return;

        document.getElementById("trainingId").value = training.id;
        document.getElementById("trainingName").value = training.trainingName || "";
        document.getElementById("category").value = training.category || "";
        document.getElementById("center").value = training.center || "";
        document.getElementById("certificateNumber").value = training.certificateNumber || "";
        document.getElementById("issueDate").value = training.issueDate || "";
        document.getElementById("expirationDate").value = training.expirationDate || "";

        certificateFile.value = "";

        document.getElementById("formTitle").textContent = "Edit Training";
        document.getElementById("saveButton").textContent = "Update Record";
        cancelEdit.hidden = false;

        form.scrollIntoView({ behavior: "smooth" });
    });
}

function deleteTraining(id) {
    if (!confirm("Are you sure you want to delete this training?")) {
        return;
    }

    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(id);

    transaction.oncomplete = function () {
        displayTrainings();
    };
}

function displayRenewalHistory() {
    if (!db) return;

    getAllHistory(function (history) {
        renewalHistory.innerHTML = "";

        if (history.length === 0) {
            renewalHistory.innerHTML =
                '<p class="empty-message">No renewal history yet.</p>';
            return;
        }

        history.sort(function (a, b) {
            return b.id - a.id;
        });

        history.forEach(function (item) {
            const card = document.createElement("div");
            card.className = "renewal-card";

            const title = document.createElement("h3");
            title.textContent = item.trainingName;
            card.appendChild(title);

            const previous = document.createElement("p");
            previous.textContent = "Previous Expiration: " + item.previousExpiry;
            card.appendChild(previous);

            const next = document.createElement("p");
            next.textContent = "New Expiration: " + item.newExpiry;
            card.appendChild(next);

            const date = document.createElement("p");
            date.className = "renewal-date";
            date.textContent = "Renewal Date: " + item.renewalDate;
            card.appendChild(date);

            renewalHistory.appendChild(card);
        });
    });
}

function resetForm() {
    form.reset();

    document.getElementById("trainingId").value = "";
    document.getElementById("formTitle").textContent = "Add New Training";
    document.getElementById("saveButton").textContent = "Save Record";

    cancelEdit.hidden = true;
    certificateFile.value = "";
}

cancelEdit.addEventListener("click", resetForm);
searchInput.addEventListener("input", displayTrainings);
statusFilter.addEventListener("change", displayTrainings);


/* =====================================
   V1.3 BACKUP AND RESTORE
===================================== */

function blobToDataURL(blob) {
    return new Promise(function (resolve, reject) {
        if (!(blob instanceof Blob)) {
            resolve(null);
            return;
        }

        const reader = new FileReader();

        reader.onload = function () {
            resolve(reader.result);
        };

        reader.onerror = function () {
            reject(new Error("Unable to read certificate file."));
        };

        reader.readAsDataURL(blob);
    });
}

function dataURLToBlob(dataURL) {
    const parts = dataURL.split(",");
    const mimeMatch = parts[0].match(/data:(.*?);base64/);

    if (!mimeMatch || !parts[1]) {
        throw new Error("Invalid certificate backup data.");
    }

    const mime = mimeMatch[1];
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }

    return new Blob([bytes], { type: mime });
}



async function createBackup() {
    if (!db) {
        throw new Error("Database is not ready.");
    }

    const trainings = await new Promise(function (resolve) {
        getAllTrainings(resolve);
    });

    const history = await new Promise(function (resolve) {
        getAllHistory(resolve);
    });

    const backupTrainings = await Promise.all(
        trainings.map(async function (record) {
            const copy = { ...record };

            if (record.certificateFile) {
                copy.certificateFile = await blobToDataURL(
                    record.certificateFile
                );
            } else {
                copy.certificateFile = null;
            }

            return copy;
        })
    );

    const backup = {
        appName: "MARITIME TRAINING TRACKER PRO",
        backupVersion: 1,
        exportedAt: new Date().toISOString(),
        trainings: backupTrainings,
        renewalHistory: history
    };

    return JSON.stringify(backup, null, 2);
}

// BACKUP BUTTON

document.getElementById("exportBackup").addEventListener(
    "click",
    async function () {
        try {
            const backupText = await createBackup();

            document.getElementById("backupOutput").value = backupText;

            document.getElementById("backupResult").style.display = "block";

            alert("Backup generated successfully!");

        } catch (error) {
            console.error(error);
            alert("Backup Error: " + error.message);
        }
    }
);



async function restoreBackup(file) {
    if (!file) return;

    if (!db) {
        alert("Database is not ready.");
        return;
    }

    if (file.size > 100 * 1024 * 1024) {
        alert("Backup file is too large. Maximum size is 100 MB.");
        return;
    }

    try {
        // READ BACKUP
        const text = await file.text();
        const backup = JSON.parse(text);

        // VALIDATE BACKUP
        if (
            backup.appName !== "MARITIME TRAINING TRACKER PRO" ||
            backup.backupVersion !== 1 ||
            !Array.isArray(backup.trainings) ||
            !Array.isArray(backup.renewalHistory)
        ) {
            throw new Error("Invalid backup file.");
        }

        // VALIDATE TRAINING RECORDS
        const trainingIDs = new Set();

        const restoredTrainings = backup.trainings.map(function (record) {
            if (
                !record ||
                !Number.isSafeInteger(record.id) ||
                record.id < 1 ||
                trainingIDs.has(record.id) ||
                typeof record.trainingName !== "string" ||
                typeof record.expirationDate !== "string"
            ) {
                throw new Error("Invalid training record.");
            }

            trainingIDs.add(record.id);

            const copy = { ...record };

            if (typeof copy.certificateFile === "string") {
                copy.certificateFile = dataURLToBlob(
                    copy.certificateFile
                );
            } else if (
                copy.certificateFile !== null &&
                copy.certificateFile !== undefined
            ) {
                throw new Error("Invalid certificate data.");
            } else {
                copy.certificateFile = null;
            }

            return copy;
        });

        // VALIDATE RENEWAL HISTORY
        const historyIDs = new Set();

        const restoredHistory = backup.renewalHistory.map(function (item) {
            if (
                !item ||
                !Number.isSafeInteger(item.id) ||
                item.id < 1 ||
                historyIDs.has(item.id) ||
                !N
