
const DB_NAME = "MaritimeTrainingDB_V2";
const STORE_NAME = "trainings";
const HISTORY_STORE = "renewalHistory";
const DOCUMENT_STORE = "documents";
const MEDICAL_STORE = "medical";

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

const request = indexedDB.open(DB_NAME, 2);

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

    if (!database.objectStoreNames.contains(DOCUMENT_STORE)) {
        database.createObjectStore(DOCUMENT_STORE, {
            keyPath: "id",
            autoIncrement: true
        });
    }

    if (!database.objectStoreNames.contains(MEDICAL_STORE)) {
        database.createObjectStore(MEDICAL_STORE, {
            keyPath: "id",
            autoIncrement: true
        });
    }
};

request.onsuccess = function(event) {
    db = event.target.result;
    displayTrainings();
    displayRenewalHistory();
    displayDocuments();
    displayMedicalRecords();
    displayArchive();
};

request.onerror = function() {
    alert("Unable to open database.");
};

function getAll(storeName, callback) {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => callback(req.result);
}


// DOCUMENT / ID MANAGEMENT

const documentForm = $("documentForm");
const documentSearch = $("documentSearch");
const cancelDocumentEdit = $("cancelDocumentEdit");

function resetDocumentForm() {
    documentForm.reset();
    $("documentId").value = "";
    $("saveDocumentButton").textContent = "Save Document";
    cancelDocumentEdit.hidden = true;
}

documentForm.addEventListener("submit", function(event) {
    event.preventDefault();

    if (!db) {
        alert("Database is not ready.");
        return;
    }

    const file = $("documentFile").files[0];

    if (file && file.size > 10 * 1024 * 1024) {
        alert("File must not exceed 10 MB.");
        return;
    }

    const id = $("documentId").value;

    getAll(DOCUMENT_STORE, function(records) {

        const previous = id
            ? records.find(r => r.id === Number(id))
            : null;

        const record = {
            name: $("documentName").value.trim(),
            number: $("documentNumber").value.trim(),
            issueDate: $("documentIssueDate").value,
            expirationDate: $("documentExpirationDate").value,
            file: file || previous?.file || null,
            fileName: file ? file.name : (previous?.fileName || ""),
            fileType: file ? file.type : (previous?.fileType || ""),
            dateAdded: previous?.dateAdded || new Date().toISOString()
        };

        if (previous) {
            record.id = previous.id;
        }

        const tx = db.transaction(DOCUMENT_STORE, "readwrite");
        const store = tx.objectStore(DOCUMENT_STORE);

        if (previous) {
            store.put(record);
        } else {
            store.add(record);
        }

                tx.oncomplete = function() {
            resetDocumentForm();
            displayDocuments();
            updateDashboard();

            alert(previous
                ? "Document updated successfully!"
                : "Document saved successfully!");
        };
        tx.onerror = function() {
            alert("Unable to save document.");
        };

    });
});

// DISPLAY DOCUMENT RECORDS

function displayDocuments() {
    if (!db) return;

    getAll(DOCUMENT_STORE, function(records) {

        const list = $("documentList");
        const search = documentSearch.value.toLowerCase().trim();

        const filtered = records.filter(function(r) {
            return (r.name || "").toLowerCase().includes(search) ||
                   (r.number || "").toLowerCase().includes(search);
        });

        list.innerHTML = "";

        if (!filtered.length) {
            list.innerHTML = "<p>No document records found.</p>";
            return;
        }

        filtered.forEach(function(record) {

            const item = document.createElement("div");
            item.className = "panel";

            const title = document.createElement("h3");
            title.textContent = record.name;

            const number = document.createElement("p");
            number.textContent =
                "Document Number: " + (record.number || "N/A");

            const issue = document.createElement("p");
            issue.textContent =
                "Issue Date: " + (record.issueDate || "N/A");

            const expiry = document.createElement("p");
            expiry.textContent =
                "Expiration Date: " + (record.expirationDate || "N/A");

            const attachment = document.createElement("p");
            attachment.textContent =
                "Attachment: " + (record.fileName || "No file attached");

            const status = document.createElement("span");
            status.className = "status";
            status.textContent = getStatus(record.expirationDate);

            item.append(
                title,
                number,
                issue,
                expiry,
                attachment,
                status
            );

            if (record.file) {

                const viewButton = document.createElement("button");
                viewButton.textContent = "View File";

                viewButton.onclick = function() {
                    const blob = record.file instanceof Blob
                        ? record.file
                        : new Blob([record.file], {
                            type: record.fileType || "application/octet-stream"
                        });

                    const url = URL.createObjectURL(blob);
                    window.open(url, "_blank");

                    setTimeout(() => URL.revokeObjectURL(url), 60000);
                };

                item.appendChild(viewButton);

                const downloadButton = document.createElement("button");
                downloadButton.textContent = "Download File";

                downloadButton.onclick = function() {
                    const blob = record.file instanceof Blob
                        ? record.file
                        : new Blob([record.file], {
                            type: record.fileType || "application/octet-stream"
                        });

                    const url = URL.createObjectURL(blob);
                    const link = document.createElement("a");

                    link.href = url;
                    link.download = record.fileName || "document";
                    link.click();

                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                };

                item.appendChild(downloadButton);
            }

            const editButton = document.createElement("button");
            editButton.textContent = "Edit";
            editButton.className = "edit-button";

            editButton.onclick = function() {
                editDocument(record.id);
            };

            const deleteButton = document.createElement("button");
            deleteButton.textContent = "Delete";
            deleteButton.className = "delete-button";

            deleteButton.onclick = function() {
                deleteDocument(record.id);
            };

            item.append(editButton, deleteButton);
            list.appendChild(item);

        });
    });
}

// EDIT DOCUMENT

function editDocument(id) {

    getAll(DOCUMENT_STORE, function(records) {

        const record = records.find(r => r.id === id);
        if (!record) return;

        $("documentId").value = record.id;
        $("documentName").value = record.name || "";
        $("documentNumber").value = record.number || "";
        $("documentIssueDate").value = record.issueDate || "";
        $("documentExpirationDate").value =
            record.expirationDate || "";

        $("documentFile").value = "";

        $("saveDocumentButton").textContent = "Update Document";
        cancelDocumentEdit.hidden = false;

        documentForm.scrollIntoView({ behavior: "smooth" });
    });
}

// DELETE DOCUMENT

function deleteDocument(id) {

    if (!confirm(
        "Are you sure you want to delete this document?"
    )) return;

    const tx = db.transaction(DOCUMENT_STORE, "readwrite");

    tx.objectStore(DOCUMENT_STORE).delete(id);

    tx.oncomplete = function() {
        displayDocuments();
        updateDashboard();

        alert("Document deleted successfully!");
    };

    tx.onerror = function() {
        alert("Unable to delete document.");
    };
}
                

// CANCEL DOCUMENT EDIT

cancelDocumentEdit.addEventListener("click", resetDocumentForm);

// SEARCH DOCUMENTS

documentSearch.addEventListener("input", displayDocuments);
                                          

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

    const expirationNA = $("expirationNA").checked;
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

    if (copRequired && !copExpirationNA && !copExpirationDate) {
        alert("Enter COP expiration date or select N/A.");
        return;
    }

    if (selectedFile) {
        const allowed =
            selectedFile.type === "application/pdf" ||
            selectedFile.type.startsWith("image/");

        if (!allowed || selectedFile.size > 10 * 1024 * 1024) {
            alert("Training certificate must be PDF or image up to 10 MB.");
            return;
        }
    }

    if (copRequired && selectedCOPFile) {
        const allowed =
            selectedCOPFile.type === "application/pdf" ||
            selectedCOPFile.type.startsWith("image/");

        if (!allowed || selectedCOPFile.size > 10 * 1024 * 1024) {
            alert("COP certificate must be PDF or image up to 10 MB.");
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

        updateDashboard();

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

            
function createTrainingViewButton(blob, label) {

    const button = document.createElement("button");
    button.textContent = label;
    button.className = "view-button";

    button.addEventListener("click", function() {

        const url = URL.createObjectURL(blob);

        const preview = document.createElement("div");

        preview.style.cssText = `
            position: fixed;
            inset: 0;
            width: 100%;
            height: 100dvh;
            background: #050b14;
            z-index: 99999;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 12px;
            box-sizing: border-box;
        `;

        const close = document.createElement("button");
        close.textContent = "✕ CLOSE";

        close.style.cssText = `
            position: absolute;
            top: 15px;
            right: 15px;
            z-index: 2;
            padding: 12px 18px;
            background: #b83232;
            color: white;
            border: none;
            border-radius: 10px;
        `;

        let viewer;

        if ((blob.type || "").startsWith("image/")) {

            viewer = document.createElement("img");
            viewer.src = url;

            viewer.style.cssText = `
                max-width: 100%;
                max-height: 100%;
                width: auto;
                height: auto;
                object-fit: contain;
            `;

        } else {

            viewer = document.createElement("iframe");
            viewer.src = url;

            viewer.style.cssText = `
                width: 100%;
                height: 100%;
                border: none;
                background: white;
            `;
        }

        close.onclick = function() {
            URL.revokeObjectURL(url);
            preview.remove();
        };

        preview.append(viewer, close);
        document.body.appendChild(preview);

    });

    return button;
}

if (r.certificateFile) {
    card.appendChild(
        createTrainingViewButton(
            r.certificateFile,
            "View Training Certificate"
        )
    );
}

if (hasCOP && r.copCertificateFile) {
    card.appendChild(
        createTrainingViewButton(
            r.copCertificateFile,
            "View COP Certificate"
        )
    );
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
                
// CENTRALIZED DASHBOARD
function updateDashboard() {
    if (!db) return;

    Promise.all([
        new Promise(resolve => getAll(STORE_NAME, resolve)),
        new Promise(resolve => getAll(DOCUMENT_STORE, resolve)),
        new Promise(resolve => getAll(MEDICAL_STORE, resolve))
    ]).then(function(results) {
        const trainings = results[0];
        const documents = results[1];
        const medical = results[2];

        const allRecords = [
            ...trainings.map(r => ({
                name: r.trainingName || "Training",
                expirationDate: r.expirationDate,
                category: "Training"
            })),
            ...documents.map(r => ({
                name: r.name || "Document",
                expirationDate: r.expirationDate,
                category: "Document / ID"
            })),
            ...medical.map(r => ({
                name: r.name || "Medical",
                expirationDate: r.expirationDate,
                category: "Medical"
            }))
        ];

        const counts = {
            Valid: 0,
            "Expiring Soon": 0,
            Expired: 0,
            "N/A": 0
        };

        allRecords.forEach(function(r) {
            const status = getStatus(r.expirationDate);
            if (counts[status] !== undefined) {
                counts[status]++;
            }
        });

        $("totalCount").textContent = allRecords.length;
        $("validCount").textContent = counts.Valid;
        $("expiringCount").textContent = counts["Expiring Soon"];
        $("expiredCount").textContent = counts.Expired;

        updateOverview(counts, allRecords.length);

        displayAllUpcoming(allRecords);
    });
}


// UPCOMING EXPIRY - ALL CATEGORIES
function displayAllUpcoming(records) {
    const container = $("upcomingExpiryList");
    container.innerHTML = "";

    const upcoming = records
        .filter(r => getStatus(r.expirationDate) === "Expiring Soon")
        .sort((a, b) =>
            a.expirationDate.localeCompare(b.expirationDate)
        );

    if (!upcoming.length) {
        container.innerHTML =
            '<p class="empty-message">No upcoming expiry.</p>';
        return;
    }

    upcoming.forEach(function(r) {
        const item = document.createElement("div");
        item.className = "upcoming-item";

        const title = document.createElement("h3");
        title.textContent = r.name;

        const category = document.createElement("p");
        category.textContent = "Category: " + r.category;

        const date = document.createElement("p");
        date.textContent = "Expiration Date: " + r.expirationDate;

        item.append(title, category, date);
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

        if (this.checked) {
            $("expirationDate").value = "";
        }
    });
}

if ($("copExpirationNA")) {
    $("copExpirationNA").addEventListener("change", function() {
        $("copExpirationDate").disabled = this.checked;

        if (this.checked) {
            $("copExpirationDate").value = "";
        }
    });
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
// CONVERT RECORD ATTACHMENTS FOR BACKUP
async function encodeRecords(records, fileFields) {
    return Promise.all(records.map(async function(record) {
        const copy = { ...record };

        for (const field of fileFields) {
            if (copy[field] instanceof Blob) {
                copy[field] = await blobToDataURL(copy[field]);
            } else if (!copy[field]) {
                copy[field] = null;
            }
        }

        return copy;
    }));
}

// RESTORE RECORD ATTACHMENTS
function decodeRecords(records, fileFields) {
    return records.map(function(record) {
        const copy = { ...record };

        for (const field of fileFields) {
            if (
                typeof copy[field] === "string" &&
                copy[field].startsWith("data:")
            ) {
                copy[field] = dataURLToBlob(copy[field]);
            } else if (typeof copy[field] === "string") {
                copy[field] = null;
            }
        }

        return copy;
    });
}

async function createBackup() {

    const [trainings, history, documents, medical] =
        await Promise.all([
            new Promise(resolve => getAll(STORE_NAME, resolve)),
            new Promise(resolve => getAll(HISTORY_STORE, resolve)),
            new Promise(resolve => getAll(DOCUMENT_STORE, resolve)),
            new Promise(resolve => getAll(MEDICAL_STORE, resolve))
        ]);

    const trainingCopies = await encodeRecords(
        trainings,
        ["certificateFile", "copCertificateFile"]
    );

    const documentCopies = await encodeRecords(
        documents,
        ["file"]
    );

    const medicalCopies = await encodeRecords(
        medical,
        ["file"]
    );

    return JSON.stringify({

        appName: "MARITIME TRAINING TRACKER PRO",
        backupVersion: 3,

        trainings: trainingCopies,
        renewalHistory: history,
        documents: documentCopies,
        medical: medicalCopies,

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

    if (!text) {
        alert("Generate backup first.");
        return;
    }

    if (window.Native && typeof Native.saveFile === "function") {
        const result = Native.saveFile(
            "Maritime-Training-Backup.json",
            text
        );

        if (result && !result.startsWith("failed:")) {
            alert("Backup saved successfully!\nLocation: " + result);
        } else {
            alert("Unable to save backup: " + result);
        }
    } else {
        alert("Native file saving is unavailable.");
    }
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

        if (
            (backup.documents !== undefined &&
             !Array.isArray(backup.documents)) ||
            (backup.medical !== undefined &&
             !Array.isArray(backup.medical))
        ) {
            throw new Error("Invalid document or medical records.");
        }

        const trainingRecords = decodeRecords(
            backup.trainings,
            ["certificateFile", "copCertificateFile"]
        );

        const documentRecords = Array.isArray(backup.documents)
            ? decodeRecords(backup.documents, ["file"])
            : null;

        const medicalRecords = Array.isArray(backup.medical)
            ? decodeRecords(backup.medical, ["file"])
            : null;

        const stores = [
            STORE_NAME,
            HISTORY_STORE
        ];

        if (documentRecords !== null) {
            stores.push(DOCUMENT_STORE);
        }

        if (medicalRecords !== null) {
            stores.push(MEDICAL_STORE);
        }

        const tx = db.transaction(stores, "readwrite");

        const trainingStore = tx.objectStore(STORE_NAME);
        const historyStore = tx.objectStore(HISTORY_STORE);

        trainingStore.clear();
        historyStore.clear();

        trainingRecords.forEach(function(record) {
            trainingStore.put(record);
        });

        backup.renewalHistory.forEach(function(record) {
            historyStore.put(record);
        });

        if (documentRecords !== null) {

            const documentStore = tx.objectStore(DOCUMENT_STORE);

            documentStore.clear();

            documentRecords.forEach(function(record) {
                documentStore.put(record);
            });
        }

        if (medicalRecords !== null) {

            const medicalStore = tx.objectStore(MEDICAL_STORE);

            medicalStore.clear();

            medicalRecords.forEach(function(record) {
                medicalStore.put(record);
            });
        }

        tx.oncomplete = function() {

            displayTrainings();
            displayRenewalHistory();
            displayArchive();

            if (documentRecords !== null) {
                displayDocuments();
            }

            if (medicalRecords !== null) {
                displayMedicalRecords();
            }

            alert("Complete backup restored successfully!");
        };

        tx.onerror = function() {
            alert("Unable to restore backup.");
        };

        tx.onabort = function() {
            alert("Restore operation was cancelled.");
        };

    } catch (error) {

        alert("Restore error: " + error.message);

    }

    this.value = "";

});


/* SECTION NAVIGATION */

document.querySelectorAll(".nav-button").forEach(function(button) {

    button.addEventListener("click", function() {

        const targetSection = button.dataset.section;
        const selectedSection = document.getElementById(targetSection);

        if (!selectedSection) {
            console.error("Section not found:", targetSection);
            return;
        }

        document.querySelectorAll(".app-section").forEach(function(section) {
            section.hidden = true;
            section.classList.remove("active");
        });

        selectedSection.hidden = false;
        selectedSection.classList.add("active");

        document.querySelectorAll(".nav-button").forEach(function(navButton) {
            navButton.classList.remove("active");
        });

        button.classList.add("active");

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });

    });

});


// SAVE MEDICAL RECORD
const medicalForm = document.getElementById("medicalForm");

const cancelMedicalEdit = document.getElementById("cancelMedicalEdit");

medicalForm.addEventListener("submit", function(event) {
    event.preventDefault();

    if (!db) {
        alert("Database is not ready.");
        return;
    }

    const file = $("medicalFile").files[0];

    if (file && file.size > 10 * 1024 * 1024) {
        alert("File must not exceed 10 MB.");
        return;
    }

    const id = $("medicalId").value;

    getAll(MEDICAL_STORE, function(records) {

        const previous = id
            ? records.find(r => r.id === Number(id))
            : null;

        const record = {
            name: $("medicalName").value.trim(),
            number: $("medicalNumber").value.trim(),
            issueDate: $("medicalIssueDate").value,
            expirationDate: $("medicalExpirationDate").value,

            file: file || previous?.file || null,
            fileName: file
                ? file.name
                : (previous?.fileName || ""),
            fileType: file
                ? file.type
                : (previous?.fileType || ""),

            dateAdded: previous?.dateAdded || new Date().toISOString()
        };

        if (previous) {
            record.id = previous.id;
        }

        const tx = db.transaction(MEDICAL_STORE, "readwrite");
        const store = tx.objectStore(MEDICAL_STORE);

        if (previous) {
            store.put(record);
        } else {
            store.add(record);
        }

        tx.oncomplete = function() {
            medicalForm.reset();
            $("medicalId").value = "";
            $("saveMedicalButton").textContent = "Save Medical Record";

            displayMedicalRecords();
            updateDashboard();

            alert(previous
                ? "Medical record updated successfully!"
                : "Medical record saved successfully!");
        };

        tx.onerror = function() {
            alert("Unable to save medical record.");
        };
    });
});
                



function displayMedicalRecords() {

    if (!db) return;

    const list = $("medicalList");

    getAll(MEDICAL_STORE, function(records) {

        const medicalCount = $("medicalCount");

        if (medicalCount) {
            medicalCount.textContent = records.length;
        }

        list.innerHTML = "";

        if (!records.length) {
            list.innerHTML = "<p>No medical records yet.</p>";
            return;
        }

        records.forEach(function(record) {

            const item = document.createElement("div");
            item.className = "panel";

            const title = document.createElement("h3");
            title.textContent = record.name;

            const number = document.createElement("p");
            number.textContent =
                "Reference Number: " + (record.number || "N/A");

            const issue = document.createElement("p");
            issue.textContent =
                "Issue Date: " + (record.issueDate || "N/A");

            const expiry = document.createElement("p");
            expiry.textContent =
                "Expiration Date: " + (record.expirationDate || "N/A");

            const attachment = document.createElement("p");
            attachment.textContent =
                "Attachment: " + (record.fileName || "No file attached");

            const status = document.createElement("span");
            status.className = "status";
            status.textContent = getStatus(record.expirationDate);

            item.append(title, number, issue, expiry, attachment, status);

            if (record.file) {

                const blob = record.file instanceof Blob
                    ? record.file
                    : new Blob([record.file], {
                        type: record.fileType || "application/octet-stream"
                    });

                const viewButton = document.createElement("button");
                viewButton.textContent = "View File";

                viewButton.onclick = function() {
                    const url = URL.createObjectURL(blob);
                    window.open(url, "_blank");
                    setTimeout(() => URL.revokeObjectURL(url), 60000);
                };

                const downloadButton = document.createElement("button");
                downloadButton.textContent = "Download File";

                downloadButton.onclick = function() {
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement("a");

                    link.href = url;
                    link.download = record.fileName || "medical-document";

                    document.body.appendChild(link);
                    link.click();
                    link.remove();

                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                };

                item.append(viewButton, downloadButton);
            }

                        const editButton = document.createElement("button");
            editButton.textContent = "Edit";
            editButton.className = "edit-button";
            editButton.onclick = function() {
                editMedical(record.id);
            };

            const deleteButton = document.createElement("button");
            deleteButton.textContent = "Delete";
            deleteButton.className = "delete-button";
            deleteButton.onclick = function() {
                deleteMedical(record.id);
            };

            item.append(editButton, deleteButton);
            list.appendChild(item);
        });
    });
}


// DELETE MEDICAL RECORD
function deleteMedical(id) {

    if (!confirm("Are you sure you want to delete this medical record?")) {
        return;
    }

    const tx = db.transaction(MEDICAL_STORE, "readwrite");

    tx.objectStore(MEDICAL_STORE).delete(id);

    tx.oncomplete = function() {
        displayMedicalRecords();
        updateDashboard();

        alert("Medical record deleted successfully!");
    };

    tx.onerror = function() {
        alert("Unable to delete medical record.");
    };
}
                

// EDIT MEDICAL RECORD
function editMedical(id) {

    getAll(MEDICAL_STORE, function(records) {

        const record = records.find(r => r.id === id);

        if (!record) {
            alert("Medical record not found.");
            return;
        }

        $("medicalId").value = record.id;
        $("medicalName").value = record.name || "";
        $("medicalNumber").value = record.number || "";
        $("medicalIssueDate").value = record.issueDate || "";
        $("medicalExpirationDate").value =
            record.expirationDate || "";

        $("medicalFile").value = "";

        $("saveMedicalButton").textContent = "Update Medical Record";
        cancelMedicalEdit.hidden = false;

        medicalForm.scrollIntoView({
            behavior: "smooth"
        });
    });
}
  
// CANCEL MEDICAL EDIT
cancelMedicalEdit.addEventListener("click", function() {

    medicalForm.reset();

    $("medicalId").value = "";

    $("saveMedicalButton").textContent = "Save Medical Record";

    cancelMedicalEdit.hidden = true;

});

                    
// SEARCH MEDICAL RECORDS
document.getElementById("medicalSearch").addEventListener("input", function() {

    const search = this.value.toLowerCase();

    getAll(MEDICAL_STORE, function(records) {

        const filtered = records.filter(function(record) {
            return (record.name || "").toLowerCase().includes(search) ||
                   (record.number || "").toLowerCase().includes(search);
        });

        const list = document.getElementById("medicalList");
        list.innerHTML = "";

        if (filtered.length === 0) {
            list.innerHTML = "<p>No matching medical records found.</p>";
            return;
        }

        filtered.forEach(function(record) {

            const item = document.createElement("div");
            item.className = "panel";

            const title = document.createElement("h3");
            title.textContent = record.name;

            const number = document.createElement("p");
            number.textContent = "Reference Number: " + (record.number || "N/A");

            const expiry = document.createElement("p");
            expiry.textContent = "Expiration Date: " + (record.expirationDate || "N/A");

            item.appendChild(title);
            item.appendChild(number);
            item.appendChild(expiry);

            list.appendChild(item);
        });

    });

});
            

// =====================================
// FILE STORAGE / ARCHIVE
// =====================================

const archiveSearch = document.getElementById("archiveSearch");
const archiveFilter = document.getElementById("archiveFilter");

function displayArchive() {

    if (!db) return;

    Promise.all([
        new Promise(resolve => getAll(STORE_NAME, resolve)),
        new Promise(resolve => getAll(HISTORY_STORE, resolve)),
        new Promise(resolve => getAll(DOCUMENT_STORE, resolve)),
        new Promise(resolve => getAll(MEDICAL_STORE, resolve))
    ]).then(function(results) {

        const trainings = results[0];
        const history = results[1];
        const documents = results[2];
        const medical = results[3];

        let files = [];

        trainings.forEach(function(r) {

            if (r.certificateFile) {
                files.push({
                    title: r.trainingName,
                    category: "Training Certificate",
                    file: r.certificateFile,
                    fileName: r.fileName || "Certificate",
                    expirationDate: r.expirationDate,
                    renewed: history.some(h =>
                        h.trainingName === r.trainingName &&
                        h.newExpiry === r.expirationDate
                    )
                });
            }

            if (r.copCertificateFile) {
                files.push({
                    title: r.trainingName + " - COP",
                    category: "COP Certificate",
                    file: r.copCertificateFile,
                    fileName: r.copFileName || "COP Certificate",
                    expirationDate: r.expirationDate,
                    renewed: false
                });
            }

        });

        documents.forEach(function(r) {
            if (r.file) {
                files.push({
                    title: r.name,
                    category: "Document / ID",
                    file: r.file,
                    fileName: r.fileName || "Document",
                    expirationDate: r.expirationDate,
                    renewed: false
                });
            }
        });

        medical.forEach(function(r) {
            if (r.file) {
                files.push({
                    title: r.name,
                    category: "Medical",
                    file: r.file,
                    fileName: r.fileName || "Medical Document",
                    expirationDate: r.expirationDate,
                    renewed: false
                });
            }
        });

        const search = archiveSearch.value.toLowerCase();
        const filter = archiveFilter.value;

        files = files.filter(function(file) {

            const matchesSearch =
                (file.title || "").toLowerCase().includes(search) ||
                file.fileName.toLowerCase().includes(search) ||
                file.category.toLowerCase().includes(search);

            const expired = file.expirationDate &&
                new Date(file.expirationDate) < new Date(
                    new Date().toDateString()
                );

            const matchesFilter =
                filter === "All" ||
                (filter === "Expired" && expired) ||
                (filter === "Renewed" && file.renewed);

            return matchesSearch && matchesFilter;
        });

        const list = document.getElementById("archiveList");

        list.innerHTML = "";

        if (!files.length) {
            list.innerHTML = "<p>No archived files found.</p>";
            return;
        }

        files.forEach(function(file) {

            const item = document.createElement("div");
            item.className = "panel";

            const title = document.createElement("h3");
            title.textContent = file.title || "Untitled";

            const category = document.createElement("p");
            category.textContent = "Category: " + file.category;

            const fileName = document.createElement("p");
            fileName.textContent = "File: " + file.fileName;

            item.append(title, category, fileName);

            const blob = file.file instanceof Blob
                ? file.file
                : new Blob([file.file], {
                    type: "application/octet-stream"
                });

            const viewButton = document.createElement("button");
            viewButton.textContent = "View File";

            
viewButton.onclick = function() {

    const url = URL.createObjectURL(blob);

    const preview = document.createElement("div");

    preview.style.cssText = `
        position: fixed;
        inset: 0;
        width: 100%;
        height: 100%;
        height: 100dvh;
        background: #050b14;
        z-index: 99999;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        box-sizing: border-box;
    `;

    const closeButton = document.createElement("button");
    closeButton.textContent = "✕ CLOSE";

    closeButton.style.cssText = `
        position: absolute;
        top: 15px;
        right: 15px;
        z-index: 2;
        padding: 12px 18px;
        background: #b83232;
        color: white;
        border: none;
        border-radius: 10px;
        font-size: 14px;
    `;

    const fileType = file.fileType || blob.type;

    let viewer;

    if (fileType.startsWith("image/")) {

        viewer = document.createElement("img");
        viewer.src = url;

        viewer.style.cssText = `
            max-width: 100%;
            max-height: 100%;
            width: auto;
            height: auto;
            object-fit: contain;
            display: block;
        `;

    } else {

        viewer = document.createElement("iframe");
        viewer.src = url;

        viewer.style.cssText = `
            width: 100%;
            height: 100%;
            border: none;
            background: white;
        `;
    }

    function closePreview() {
        URL.revokeObjectURL(url);
        preview.remove();
    }

    closeButton.onclick = closePreview;

    preview.append(viewer, closeButton);
    document.body.appendChild(preview);
};
            

            const downloadButton = document.createElement("button");
            downloadButton.textContent = "Download File";

            downloadButton.onclick = function() {
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");

                link.href = url;
                link.download = file.fileName;

                document.body.appendChild(link);
                link.click();
                link.remove();

                setTimeout(function() {
                    URL.revokeObjectURL(url);
                }, 60000);
            };

            item.append(viewButton, downloadButton);
            list.appendChild(item);

        });

    }).catch(function(error) {
        console.error("Archive loading error:", error);
    });

}

archiveSearch.addEventListener("input", displayArchive);
archiveFilter.addEventListener("change", displayArchive);
