
const DB_NAME = "MaritimeTrainingDB_V2";
const STORE_NAME = "trainings";
const HISTORY_STORE = "renewalHistory";

let db;

const $ = id => document.getElementById(id);

const form = $("trainingForm");
const trainingList = $("trainingList");
const searchInput = $("searchInput");
const statusFilter = $("statusFilter");
const cancelEdit = $("cancelEdit");
const certificateFile = $("certificateFile");
const renewalHistory = $("renewalHistory");

function getStatus(date) {
    if (!date) return "N/A";

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const expiry = new Date(date + "T00:00:00");
    const days = Math.ceil((expiry - today) / 86400000);

    if (days < 0) return "Expired";
    if (days <= 90) return "Expiring Soon";
    return "Valid";
}

const request = indexedDB.open(DB_NAME, 1);

request.onupgradeneeded = function(event) {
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

request.onsuccess = function(event) {
    db = event.target.result;
    displayTrainings();
    displayRenewalHistory();
};

request.onerror = function() {
    alert("Unable to open database.");
};

function getAll(storeName, callback) {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => callback(req.result);
}

function resetForm() {
    form.reset();
    $("trainingId").value = "";
    $("formTitle").textContent = "Add New Training";
    $("saveButton").textContent = "Save Record";
    cancelEdit.hidden = true;
    certificateFile.value = "";
    $("copRequired").value = "Not Required";
$("copStatus").value = "Pending";
$("copCertificateNumber").value = "";
$("copIssueDate").value = "";
$("copExpirationDate").value = "";
$("copExpirationNA").checked = false;
$("copExpirationDate").disabled = false;
$("copCertificateFile").value = "";
toggleCOPFields();
    form.scrollIntoView({ behavior: "smooth" });
}
function toggleCOPFields() {
    const required = $("copRequired").value === "Required";
    $("copFields").hidden = !required;
}

$("copRequired").addEventListener("change", toggleCOPFields);

toggleCOPFields();
.addEventListener("submit", function(event) {
    event.preventDefault();
    alert("SAVE BUTTON EVENT WORKING");

    const name = $("trainingName").value.trim();
    const selectedFile = certificateFile.files[0];
    const selectedCOPFile = $("copCertificateFile").files[0];
    const copRequired = $("copRequired").value === "Required";
    const copExpirationNA = $("copExpirationNA").checked;
    const copExpirationDate = copExpirationNA
    ? ""
    : $("copExpirationDate").value;
    const expirationNA = $("expirationNA")?.checked || false;
    const expirationDate = expirationNA ? "" : $("expirationDate").value;

    if (!name) {
        alert("Please enter Training Name.");
        return;
    }

    if (!expirationNA && !expirationDate) {
        alert("Enter an expiration date or select N/A.");
        return;
    }

    
function toggleCOPFields() {

    if (selectedFile) {
        const allowed =
            selectedFile.type === "application/pdf" ||
            selectedFile.type.startsWith("image/");

        if (!allowed) {
            alert("Please select a PDF or image.");
            return;
        }

        if (selectedFile.size > 10 * 1024 * 1024) {
            alert("Maximum file size is 10 MB.");
            return;
        }
    }
    
if (copRequired && selectedCOPFile) {
    const allowed =
        selectedCOPFile.type === "application/pdf" ||
        selectedCOPFile.type.startsWith("image/");

    if (!allowed) {
        alert("Please select a valid COP PDF or image.");
        return;
    }

    if (selectedCOPFile.size > 10 * 1024 * 1024) {
        alert("COP certificate maximum file size is 10 MB.");
        return;
    }
}
    

    const idValue = $("trainingId").value;

    getAll(STORE_NAME, function(records) {
        const previous = idValue
            ? records.find(r => r.id === Number(idValue))
            : null;

        const record = {
            trainingName: name,
            category: $("category").value.trim(),
            center: $("center").value.trim(),
            certificateNumber: $("certificateNumber").value.trim(),
            issueDate: $("issueDate").value,
            expirationDate: expirationDate,
            copRequired: copRequired,
copStatus: copRequired ? $("copStatus").value : "Not Required",
copCertificateNumber: copRequired
    ? $("copCertificateNumber").value.trim()
    : "",
copIssueDate: copRequired ? $("copIssueDate").value : "",
copExpirationDate: copRequired ? copExpirationDate : "",
copCertificateFile: copRequired
    ? (previous?.copCertificateFile || null)
    : null,
copFileName: copRequired ? (previous?.copFileName || "") : "",
copFileType: copRequired ? (previous?.copFileType || "") : "",
copExpirationNA: copRequired ? copExpirationNA : false,
            certificateFile: previous?.certificateFile || null,
            fileName: previous?.fileName || "",
            fileType: previous?.fileType || ""
        };

        if (previous) record.id = previous.id;

        if (selectedFile) {
            record.certificateFile = selectedFile;
            record.fileName = selectedFile.name;
            record.fileType = selectedFile.type;
        }
        
         if (copRequired && selectedCOPFile) {
         record.copCertificateFile = selectedCOPFile;
         record.copFileName = selectedCOPFile.name;
         record.copFileType = selectedCOPFile.type;
        }
        

        
form.addEventListener("submit", function(event) {
    event.preventDefault();

    if (!db) {
        alert("Database is not ready. Please try again.");
        return;
    }

    const name = $("trainingName").value.trim();
    const selectedFile = certificateFile.files[0];
    const selectedCOPFile = $("copCertificateFile").files[0];

    const copRequired = $("copRequired").value === "Required";
    const copExpirationNA = $("copExpirationNA").checked;
    const copExpirationDate = copExpirationNA
        ? ""
        : $("copExpirationDate").value;

    const expirationNA = $("expirationNA")?.checked || false;
    const expirationDate = expirationNA
        ? ""
        : $("expirationDate").value;

    if (!name) {
        alert("Please enter Training Name.");
        return;
    }

    if (!expirationNA && !expirationDate) {
        alert("Enter an expiration date or select N/A.");
        return;
    }

    if (selectedFile) {
        const allowed =
            selectedFile.type === "application/pdf" ||
            selectedFile.type.startsWith("image/");

        if (!allowed || selectedFile.size > 10 * 1024 * 1024) {
            alert("Training certificate must be a PDF or image up to 10 MB.");
            return;
        }
    }

    if (copRequired && selectedCOPFile) {
        const allowed =
            selectedCOPFile.type === "application/pdf" ||
            selectedCOPFile.type.startsWith("image/");

        if (!allowed || selectedCOPFile.size > 10 * 1024 * 1024) {
            alert("COP certificate must be a PDF or image up to 10 MB.");
            return;
        }
    }

    const idValue = $("trainingId").value;

    getAll(STORE_NAME, function(records) {
        const previous = idValue
            ? records.find(r => r.id === Number(idValue))
            : null;

        const record = {
            trainingName: name,
            category: $("category").value.trim(),
            center: $("center").value.trim(),
            certificateNumber: $("certificateNumber").value.trim(),
            issueDate: $("issueDate").value,
            expirationDate: expirationDate,

            copRequired: copRequired,
            copStatus: copRequired
                ? $("copStatus").value
                : "Not Required",

            copCertificateNumber: copRequired
                ? $("copCertificateNumber").value.trim()
                : "",

            copIssueDate: copRequired
                ? $("copIssueDate").value
                : "",

            copExpirationDate: copRequired
                ? copExpirationDate
                : "",

            copExpirationNA: copRequired
                ? copExpirationNA
                : false,

            copCertificateFile: copRequired
                ? (previous?.copCertificateFile || null)
                : null,

            copFileName: copRequired
                ? (previous?.copFileName || "")
                : "",

            copFileType: copRequired
                ? (previous?.copFileType || "")
                : "",

            certificateFile: previous?.certificateFile || null,
            fileName: previous?.fileName || "",
            fileType: previous?.fileType || ""
        };

        if (previous) {
            record.id = previous.id;
        }

        if (selectedFile) {
            record.certificateFile = selectedFile;
            record.fileName = selectedFile.name;
            record.fileType = selectedFile.type;
        }

        if (copRequired && selectedCOPFile) {
            record.copCertificateFile = selectedCOPFile;
            record.copFileName = selectedCOPFile.name;
            record.copFileType = selectedCOPFile.type;
        }

        const tx = db.transaction(
            [STORE_NAME, HISTORY_STORE],
            "readwrite"
        );

        const store = tx.objectStore(STORE_NAME);

        if (previous) {
            if (previous.expirationDate !== expirationDate) {
                tx.objectStore(HISTORY_STORE).add({
                    trainingName: name,
                    previousExpiry: previous.expirationDate || "N/A",
                    newExpiry: expirationDate || "N/A",
                    renewalDate: new Date().toISOString().slice(0, 10)
                });
            }

            store.put(record);
        } else {
            store.add(record);
        }

        tx.oncomplete = function() {
            resetForm();
            displayTrainings();
            displayRenewalHistory();
            alert("Training saved successfully!");
        };

        tx.onerror = function() {
            alert("Unable to save training: " +
                (tx.error?.message || "Database error."));
        };

        tx.onabort = function() {
            alert("Save operation was cancelled.");
        };
    });
});
        

function displayTrainings() {
    if (!db) return;

    getAll(STORE_NAME, function(records) {
        trainingList.innerHTML = "";

        let counts = {
            Valid: 0,
            "Expiring Soon": 0,
            Expired: 0,
            "N/A": 0
        };

        records.forEach(r => counts[getStatus(r.expirationDate)]++);

        $("totalCount").textContent = records.length;
        $("validCount").textContent = counts.Valid;
        $("expiringCount").textContent = counts["Expiring Soon"];
        $("expiredCount").textContent = counts.Expired;

        updateOverview(counts, records.length);
        displayUpcoming(records);

        const query = searchInput.value.toLowerCase().trim();
        const filter = statusFilter.value;

        const filtered = records.filter(function(r) {
            const status = getStatus(r.expirationDate);

            const matches =
                (r.trainingName || "").toLowerCase().includes(query) ||
                (r.category || "").toLowerCase().includes(query) ||
                (r.certificateNumber || "").toLowerCase().includes(query);

            return matches && (filter === "All" || filter === status);
        });

        if (!filtered.length) {
            trainingList.innerHTML =
                '<p class="empty-message">No training records found.</p>';
            return;
        }

        filtered.forEach(function(r) {
            const card = document.createElement("div");
            card.className = "training-card";

            const title = document.createElement("h3");
            title.textContent = r.trainingName;
            card.appendChild(title);

            
const hasCOP = r.copRequired === true || r.copStatus === "With COP";

const details = [
    ["Category", r.category],
    ["Training Center", r.center],
    ["Training Certificate No.", r.certificateNumber],
    ["Training Issue Date", r.issueDate],
    ["Training Expiration Date", r.expirationDate || "N/A"],
    ["COP Requirement", hasCOP ? "Required" : "Not Required"]
];

if (hasCOP) {
    details.push(
        ["COP Status", r.copStatus === "With COP" ? "Received" : (r.copStatus || "Pending")],
        ["COP Certificate No.", r.copCertificateNumber],
        ["COP Issue Date", r.copIssueDate],
        ["COP Expiration Date", r.copExpirationDate || "N/A"]
    );
}
            

            details.forEach(function(d) {
                const p = document.createElement("p");
                p.textContent = d[0] + ": " + (d[1] || "-");
                card.appendChild(p);
            });

            const badge = document.createElement("span");
            badge.className = "status";
            badge.textContent = getStatus(r.expirationDate);
            card.appendChild(badge);

            if (r.certificateFile) {
                const link = document.createElement("a");
                link.className = "certificate-link";
                link.href = URL.createObjectURL(r.certificateFile);
                link.target = "_blank";
                link.rel = "noopener";
                link.textContent = "View Certificate: " + r.fileName;
                card.appendChild(document.createElement("br"));
                card.appendChild(link);
            }
            
if (hasCOP && r.copCertificateFile) {
    const copLink = document.createElement("a");
    copLink.className = "certificate-link";
    copLink.href = URL.createObjectURL(r.copCertificateFile);
    copLink.target = "_blank";
    copLink.rel = "noopener";
    copLink.textContent = "View COP Certificate: " + r.copFileName;
    card.appendChild(document.createElement("br"));
    card.appendChild(copLink);
                                       }
            
            const edit = document.createElement("button");
            edit.textContent = "Edit";
            edit.className = "edit-button";
            edit.addEventListener("click", () => editTraining(r.id));
            card.appendChild(edit);

            const del = document.createElement("button");
            del.textContent = "Delete";
            del.className = "delete-button";
            del.addEventListener("click", () => deleteTraining(r.id));
            card.appendChild(del);

            trainingList.appendChild(card);
        });
    });
}

function updateOverview(counts, total) {
    ["valid", "expiring", "expired"].forEach(function(key) {
        const count = counts[
            key === "valid" ? "Valid" :
            key === "expiring" ? "Expiring Soon" : "Expired"
        ];

        const percent = total
            ? Math.round(count / total * 100)
            : 0;

        $(key + "Percent").textContent = percent + "%";
        $(key + "Progress").style.width = percent + "%";
    });
}

function displayUpcoming(records) {
    const container = $("upcomingExpiryList");
    container.innerHTML = "";

    const upcoming = records
        .filter(r => getStatus(r.expirationDate) === "Expiring Soon")
        .sort((a, b) => a.expirationDate.localeCompare(b.expirationDate));

    if (!upcoming.length) {
        container.innerHTML =
            '<p class="empty-message">No upcoming certificate expiry.</p>';
        return;
    }

    upcoming.forEach(function(r) {
        const item = document.createElement("div");
        item.className = "upcoming-item";

        const title = document.createElement("h3");
        title.textContent = r.trainingName;

        const date = document.createElement("p");
        date.textContent = "Expiration Date: " + r.expirationDate;

        item.append(title, date);
        container.appendChild(item);
    });
}

function editTraining(id) {
    getAll(STORE_NAME, function(records) {
        const r = records.find(item => item.id === id);
        if (!r) return;

        $("trainingId").value = r.id;
        $("trainingName").value = r.trainingName || "";
        $("category").value = r.category || "";
        $("center").value = r.center || "";
        $("certificateNumber").value = r.certificateNumber || "";
        $("issueDate").value = r.issueDate || "";
        $("expirationDate").value = r.expirationDate || "";

        if ($("expirationNA")) {
            $("expirationNA").checked = !r.expirationDate;
            $("expirationDate").disabled = !r.expirationDate;
        }

        
const requiresCOP = r.copRequired === true ||
    r.copStatus === "With COP" ||
    r.copStatus === "Pending" ||
    r.copStatus === "Received";

$("copRequired").value = requiresCOP ? "Required" : "Not Required";
$("copStatus").value = r.copStatus === "With COP"
    ? "Received"
    : (r.copStatus === "Pending" || r.copStatus === "Received"
        ? r.copStatus
        : "Pending");
$("copCertificateNumber").value = r.copCertificateNumber || "";
$("copIssueDate").value = r.copIssueDate || "";
$("copExpirationDate").value = r.copExpirationDate || "";

$("copExpirationNA").checked = r.copExpirationNA || false;
$("copExpirationDate").disabled = $("copExpirationNA").checked;

$("copCertificateFile").value = "";

toggleCOPFields();
        

        certificateFile.value = "";
        $("formTitle").textContent = "Edit Training";
        $("saveButton").textContent = "Update Record";
        cancelEdit.hidden = false;
        form.scrollIntoView({ behavior: "smooth" });
    });
}

function deleteTraining(id) {
    if (!confirm("Delete this training record?")) return;

    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = displayTrainings;
}

function displayRenewalHistory() {
    if (!db) return;

    getAll(HISTORY_STORE, function(items) {
        renewalHistory.innerHTML = "";

        if (!items.length) {
            renewalHistory.innerHTML =
                '<p class="empty-message">No renewal history yet.</p>';
            return;
        }

        items.sort((a, b) => b.id - a.id);

        items.forEach(function(item) {
            const card = document.createElement("div");
            card.className = "renewal-card";

            const title = document.createElement("h3");
            title.textContent = item.trainingName;

            const oldDate = document.createElement("p");
            oldDate.textContent = "Previous Expiration: " + item.previousExpiry;

            const newDate = document.createElement("p");
            newDate.textContent = "New Expiration: " + item.newExpiry;

            const date = document.createElement("p");
            date.textContent = "Renewal Date: " + item.renewalDate;

            card.append(title, oldDate, newDate, date);
            renewalHistory.appendChild(card);
        });
    });
}

cancelEdit.addEventListener("click", resetForm);
searchInput.addEventListener("input", displayTrainings);
statusFilter.addEventListener("change", displayTrainings);

if ($("expirationNA")) {
    $("expirationNA").addEventListener("change", function() {
        $("expirationDate").disabled = this.checked;
        if (this.checked) $("expirationDate").value = "";
    });
    if ($("copExpirationNA")) {
    $("copExpirationNA").addEventListener("change", function() {
        $("copExpirationDate").disabled = this.checked;
        if (this.checked) $("copExpirationDate").value = "";
    });
    }
}

/* BACKUP */

function blobToDataURL(blob) {
    return new Promise(function(resolve, reject) {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Unable to read file."));
        reader.readAsDataURL(blob);
    });
}

function dataURLToBlob(data) {
    const parts = data.split(",");
    const mime = parts[0].match(/data:(.*?);base64/)[1];
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }

    return new Blob([bytes], { type: mime });
}

async function createBackup() {
    const trainings = await new Promise(resolve =>
        getAll(STORE_NAME, resolve)
    );

    const history = await new Promise(resolve =>
        getAll(HISTORY_STORE, resolve)
    );

    const copies = await Promise.all(trainings.map(async function(r) {
        const copy = { ...r };
        copy.certificateFile = r.certificateFile
            ? await blobToDataURL(r.certificateFile)
            : null;
        
         
copy.copCertificateFile = r.copCertificateFile
    ? await blobToDataURL(r.copCertificateFile)
    : null;
        
        
        return copy;
    }));

    return JSON.stringify({
        appName: "MARITIME TRAINING TRACKER PRO",
        backupVersion: 2,
        trainings: copies,
        renewalHistory: history,
        exportedAt: new Date().toISOString()
    }, null, 2);
}

$("exportBackup").addEventListener("click", async function() {
    try {
        const data = await createBackup();
        $("backupOutput").value = data;
        $("backupResult").style.display = "block";
        alert("Backup generated successfully!");
    } catch (error) {
        alert("Backup error: " + error.message);
    }
});

$("saveBackup").addEventListener("click", function() {
    const text = $("backupOutput").value;
    if (!text) return;

    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "Maritime-Training-Backup.json";
    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$("importBackup").addEventListener("change", async function() {
    const file = this.files[0];
    if (!file) return;

    try {
        if (file.size > 100 * 1024 * 1024) {
            throw new Error("Maximum backup size is 100 MB.");
        }

        const backup = JSON.parse(await file.text());

        if (
            backup.appName !== "MARITIME TRAINING TRACKER PRO" ||
            !Array.isArray(backup.trainings) ||
            !Array.isArray(backup.renewalHistory)
        ) {
            throw new Error("Invalid backup file.");
        }

        const records = backup.trainings.map(function(r) {
            const copy = { ...r };

            if (typeof copy.certificateFile === "string") {
                copy.certificateFile = dataURLToBlob(copy.certificateFile);
            } else {
                copy.certificateFile = null;
            }
            if (typeof copy.copCertificateFile === "string") {
    copy.copCertificateFile = dataURLToBlob(copy.copCertificateFile);
} else {
    copy.copCertificateFile = null;
            }

            return copy;
        });

        const tx = db.transaction(
            [STORE_NAME, HISTORY_STORE],
            "readwrite"
        );

        const store = tx.objectStore(STORE_NAME);
        const historyStore = tx.objectStore(HISTORY_STORE);

        store.clear();
        historyStore.clear();

        records.forEach(r => store.put(r));
        backup.renewalHistory.forEach(r => historyStore.put(r));

        tx.oncomplete = function() {
            displayTrainings();
            displayRenewalHistory();
            alert("Backup restored successfully!");
        };

        tx.onerror = () => alert("Unable to restore backup.");
    } catch (error) {
        alert("Restore error: " + error.message);
    }

    this.value = "";
});
            
