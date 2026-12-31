
const DB_NAME = "MaritimeTrainingDB_V2";
const STORE_NAME = "trainings";
const HISTORY_STORE = "renewalHistory";
const DOCUMENT_STORE = "documents";
const MEDICAL_STORE = "medical";
const SEA_SERVICE_STORE = "seaService";

let db;

const $ = id => document.getElementById(id);

const form = $("trainingForm");
const trainingList = $("trainingList");
const searchInput = $("searchInput");
const statusFilter = $("statusFilter");
const cancelEdit = $("cancelEdit");
const certificateFile = $("certificateFile");
const copCertificateFile = $("copCertificateFile");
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

const request = indexedDB.open(DB_NAME, 3);

request.onupgradeneeded = function(event) {
    const database = event.target.result;

    if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, {
            keyPath: "id",
            autoIncrement: true
        });
    }
    //HISTORY STORE
    if (!database.objectStoreNames.contains(HISTORY_STORE)) {
        database.createObjectStore(HISTORY_STORE, {
            keyPath: "id",
            autoIncrement: true
        });
    }
     //DOCUMENT STORE
    if (!database.objectStoreNames.contains(DOCUMENT_STORE)) {
        database.createObjectStore(DOCUMENT_STORE, {
            keyPath: "id",
            autoIncrement: true
        });
    }
     // MEDICAL STORE
    if (!database.objectStoreNames.contains(MEDICAL_STORE)) {
        database.createObjectStore(MEDICAL_STORE, {
            keyPath: "id",
            autoIncrement: true
        });
    }
    // SEA SERVICE STORE
    if (!database.objectStoreNames.contains(SEA_SERVICE_STORE)) {
    database.createObjectStore(SEA_SERVICE_STORE, {
        keyPath: "id",
        autoIncrement: true
    });
}
};

request.onsuccess = function(event) {
    db = event.target.result;
    db.onversionchange = function() {
        db.close();
        db = null;
        lockApplication();
    };
    // Do not read or render personal records until authentication succeeds.
    if (typeof isAuthenticated !== "undefined" && isAuthenticated) {
        refreshProtectedViews();
    }
};

request.onerror = function() {
    alert("Unable to open database.");
};

function secureTransaction(storeNames, mode) {
    if (typeof isAuthenticated === "undefined" || !isAuthenticated) {
        throw new Error("Access denied. Please unlock the application first.");
    }
    if (!db) {
        throw new Error("Database is not ready.");
    }
    return db.transaction(storeNames, mode);
}


function refreshProtectedViews() {
    if (!isAuthenticated || !db) return;

    displayTrainings();
    displayRenewalHistory();
    displayDocuments();
    displayMedicalRecords();
    displayArchive();

    // SEA SERVICE
    if (typeof displaySeaService === "function") {
        displaySeaService();
    }
}


function getAll(storeName, callback) {
    if (!isAuthenticated || !db) return;
    const tx = secureTransaction(storeName, "readonly");
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => callback(req.result);
}
// MULTIPLE FILE ATTACHMENT HELPERS

function getSelectedFiles(inputId) {
    const input = $(inputId);

    if (!input || !input.files) return [];

    return Array.from(input.files);
}

function getExistingAttachments(record, arrayField, legacyField, nameField, typeField) {
    if (Array.isArray(record?.[arrayField])) {
        return record[arrayField];
    }

    if (record?.[legacyField]) {
        return [{
            blob: record[legacyField],
            fileName: record[nameField] || "Attachment",
            fileType: record[typeField] || record[legacyField].type || ""
        }];
    }

    return [];
}

function validateAttachments(files) {
    for (const file of files) {
        const allowed =
            file.type === "application/pdf" ||
            file.type.startsWith("image/");

        if (!allowed) {
            alert("Only PDF and image files are allowed.");
            return false;
        }

        if (file.size > 10 * 1024 * 1024) {
            alert("Each file must not exceed 10 MB.");
            return false;
        }
    }

    return true;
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

    const selectedFiles = Array.from($("documentFile").files);

    const invalidFile = selectedFiles.find(function(file) {
        const allowed =
            file.type === "application/pdf" ||
            file.type.startsWith("image/");

        return !allowed || file.size > 10 * 1024 * 1024;
    });

    if (invalidFile) {
        alert("Document files must be PDF or images up to 10 MB each.");
        return;
    }

    const id = $("documentId").value;

    getAll(DOCUMENT_STORE, function(records) {

        const previous = id
            ? records.find(r => r.id === Number(id))
            : null;

        const noExpiration = $("documentNoExpiration").checked;

        const newExpiration = noExpiration
            ? ""
            : $("documentExpirationDate").value;

        const previousFiles = Array.isArray(previous?.files)
            ? previous.files
            : (previous?.file ? [{
                blob: previous.file,
                fileName: previous.fileName || "Document",
                fileType: previous.fileType || ""
            }] : []);

        const newFiles = selectedFiles.map(function(file) {
            return {
                blob: file,
                fileName: file.name,
                fileType: file.type
            };
        });

        const documentFiles = selectedFiles.length
            ? previousFiles.concat(newFiles)
            : previousFiles;

        const record = {
            name: $("documentName").value.trim(),
            number: $("documentNumber").value.trim(),
            placeOfIssue: $("documentPlaceOfIssue").value.trim(),
            issueDate: $("documentIssueDate").value,
            expirationDate: newExpiration,
            noExpiration: noExpiration,

            files: documentFiles,

            file: documentFiles.length
                ? documentFiles[0].blob
                : null,

            fileName: documentFiles.length
                ? documentFiles[0].fileName
                : "",

            fileType: documentFiles.length
                ? documentFiles[0].fileType
                : "",

            dateAdded: previous?.dateAdded || new Date().toISOString()
        };

        if (previous) {
            record.id = previous.id;
        }

        const tx = secureTransaction(
            previous
                ? [DOCUMENT_STORE, HISTORY_STORE]
                : [DOCUMENT_STORE],
            "readwrite"
        );

        const store = tx.objectStore(DOCUMENT_STORE);

        if (previous) {
            store.put(record);

            if (
                previous.expirationDate &&
                newExpiration &&
                previous.expirationDate !== newExpiration
            ) {
                tx.objectStore(HISTORY_STORE).add({
                    trainingName: record.name,
                    category: "Document / ID",
                    previousExpiry: previous.expirationDate,
                    newExpiry: newExpiration,
                    renewalDate: new Date().toISOString().split("T")[0]
                });
            }

        } else {
            store.add(record);
        }

        tx.oncomplete = function() {
            resetDocumentForm();
            displayDocuments();
            updateDashboard();

            if (typeof displayRenewalHistory === "function") {
                displayRenewalHistory();
            }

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

            const attachments = Array.isArray(r.files) && r.files.length
                ? r.files
                : [];

            const fileMatch = attachments.some(function(file) {
                return (file.fileName || "").toLowerCase().includes(search);
            });

            return (r.name || "").toLowerCase().includes(search) ||
                   (r.number || "").toLowerCase().includes(search) ||
                   (r.placeOfIssue || "").toLowerCase().includes(search) ||
                   fileMatch;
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

            const place = document.createElement("p");
            place.textContent =
                "Place of Issue: " + (record.placeOfIssue || "N/A");

            const issue = document.createElement("p");
            issue.textContent =
                "Issue Date: " + (record.issueDate || "N/A");

            const expiry = document.createElement("p");
            expiry.textContent =
                "Expiration Date: " +
                (record.noExpiration ? "N/A - No Expiration" : (record.expirationDate || "N/A"));

            const attachments =
                Array.isArray(record.files) && record.files.length
                    ? record.files
                    : (record.file ? [{
                        blob: record.file,
                        fileName: record.fileName || "Document File",
                        fileType: record.fileType || ""
                    }] : []);

            const attachment = document.createElement("p");
            attachment.textContent = attachments.length
                ? "Attachments: " + attachments.length + " file(s)"
                : "Attachment: No file attached";

            const status = document.createElement("span");
            status.className = "status";
            status.textContent = record.noExpiration
                ? "No Expiration"
                : getStatus(record.expirationDate);

            item.append(
                title,
                number,
                place,
                issue,
                expiry,
                attachment,
                status
            );

            
if (attachments.length) {

    const viewButton = document.createElement("button");

    viewButton.textContent =
        "View File (" + attachments.length + ")";

    viewButton.className = "view-button";

    viewButton.onclick = function() {

    showTrainingAttachments(
        attachments,
        record.name + " - Document / ID",
        record.id,
        "files",
        DOCUMENT_STORE
    );

};

    item.appendChild(viewButton);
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

// ============================================
// PROFESSIONAL SEA SERVICE REPORT GENERATOR
// ============================================

function generateSeaServiceReport() {

    if (!db || !isAuthenticated) {
        alert("Please unlock the application first.");
        return;
    }

    const seafarerName =
        $("reportSeafarerName").value.trim();

    const seafarerRank =
        $("reportSeafarerRank").value.trim();

    if (!seafarerName) {
        alert("Please enter the seafarer's full name.");
        return;
    }

    getAll(SEA_SERVICE_STORE, function(records) {

        if (!records || records.length === 0) {
            alert("No sea service records available.");
            return;
        }

        const sortedRecords = [...records].sort(function(a, b) {
            return (a.signOnDate || "").localeCompare(
                b.signOnDate || ""
            );
        });

        const totalDays = calculateUniqueSeaServiceDays(records);

        const rows = sortedRecords.map(function(record, index) {

            const days = calculateSeaService(
                record.signOnDate,
                record.signOffDate
            );

            const status = record.signOffDate
                ? "Completed"
                : "Currently Onboard";

            return `
                <tr>
                    <td>${index + 1}</td>
                    <td>${escapeReportHTML(record.vesselName)}</td>
                    <td>${escapeReportHTML(record.imoNumber || "N/A")}</td>
                    <td>${escapeReportHTML(record.vesselType)}</td>
                    <td>${escapeReportHTML(record.shippingCompany)}</td>
                    <td>${escapeReportHTML(record.seaRank)}</td>
                    <td>${record.signOnDate || "N/A"}</td>
                    <td>${record.signOffDate || "Present"}</td>
                    <td>${days}</td>
                    <td>${status}</td>
                </tr>
            `;
        }).join("");

        const preview = $("seaServiceReportPreview");

        preview.innerHTML = `
            <div id="professionalSeaServiceReport">

                <div class="report-header">
                    <h1>SEA SERVICE RECORD</h1>
                    <p>PROFESSIONAL EMPLOYMENT HISTORY</p>
                </div>

                <h3>SEAFARER INFORMATION</h3>

                <table class="report-info">
                    <tr>
                        <th>Full Name</th>
                        <td>${escapeReportHTML(seafarerName)}</td>
                    </tr>
                    <tr>
                        <th>Current / Highest Rank</th>
                        <td>${escapeReportHTML(seafarerRank || "Not specified")}</td>
                    </tr>
                    <tr>
                        <th>Report Date</th>
                        <td>${new Date().toLocaleDateString()}</td>
                    </tr>
                </table>

                <h3>SEA SERVICE SUMMARY</h3>

                <div class="report-summary">
                    <div>
                        <strong>${totalDays}</strong>
                        <span>Total Unique Service Days</span>
                    </div>
                    <div>
                        <strong>${records.length}</strong>
                        <span>Total Contracts</span>
                    </div>
                </div>

                <h3>VESSEL EMPLOYMENT HISTORY</h3>

                <div class="report-table-wrap">
                    <table class="report-history">
                        <thead>
                            <tr>
                                <th>No.</th>
                                <th>Vessel</th>
                                <th>IMO</th>
                                <th>Type</th>
                                <th>Company</th>
                                <th>Rank</th>
                                <th>Sign-on</th>
                                <th>Sign-off</th>
                                <th>Days</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>${rows}</tbody>
                    </table>
                </div>

                <p class="report-note">
                    This report is generated from the sea service
                    records stored in Maritime Training Tracker PRO.
                    Please verify all entries against official
                    discharge books, certificates, and company records.
                </p>

                <div class="report-footer">
                    MARITIME TRAINING TRACKER PRO
                </div>

            </div>
        `;

        preview.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    });
}

// ============================================
// SEA SERVICE REPORT PRINT / SAVE AS PDF
// ============================================


function printSeaServiceReport() {

    const report = $("professionalSeaServiceReport");

    if (!report) {
        alert("Please generate the Sea Service Report first.");
        return;
    }

    if (
        !window.Native ||
        typeof Native.printHtml !== "function"
    ) {
        alert("Native Android printing is unavailable. Please use the installed updated APK.");
        return;
    }

    try {

        const reportHTML = report.outerHTML;

        const printStyles = `
            <style>
                @page {
                    size: A4 landscape;
                    margin: 12mm;
                }

                * {
                    box-sizing: border-box;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                }

                body {
                    margin: 0;
                    padding: 0;
                    background: white;
                    color: #172337;
                    font-family: Arial, sans-serif;
                }

                #professionalSeaServiceReport {
                    width: 100%;
                    min-width: 0;
                    padding: 0;
                    border: none;
                    border-radius: 0;
                }

                .report-header {
                    background: #071a33;
                    color: #d6b45c;
                    text-align: center;
                    padding: 22px;
                    border-bottom: 5px solid #c9a44c;
                }

                .report-summary {
                    display: flex;
                    gap: 10px;
                }

                .report-summary div {
                    flex: 1;
                    background: #071a33;
                    color: white;
                    padding: 12px;
                    text-align: center;
                    border-bottom: 4px solid #c9a44c;
                }

                .report-summary strong {
                    display: block;
                    color: #e0bd62;
                    font-size: 22px;
                }

                table {
                    width: 100%;
                    border-collapse: collapse;
                    font-size: 9px;
                }

                th, td {
                    border: 1px solid #cbd2dc;
                    padding: 6px 4px;
                    text-align: left;
                    overflow-wrap: anywhere;
                }

                .report-history thead {
                    display: table-header-group;
                    background: #071a33;
                    color: white;
                }

                .report-history tr {
                    break-inside: avoid;
                }

                .report-note {
                    margin-top: 20px;
                    padding: 10px;
                    background: #f5f6f8;
                    border-left: 3px solid #c9a44c;
                    font-size: 9px;
                }
            </style>
        `;

        Native.printHtml(
            printStyles + reportHTML
        );

    } catch (error) {
        console.error("Print error:", error);
        alert("Unable to print report: " + error.message);
    }
}




// Connect Print Button
$("printSeaServiceReport").addEventListener(
    "click",
    printSeaServiceReport
);


// Escape user-entered text before inserting it into HTML
function escapeReportHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, function(char) {
        return {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[char];
    });
}


// Merge overlapping service periods to avoid double-counting
function calculateUniqueSeaServiceDays(records) {

    const intervals = records
        .filter(function(record) {
            return record.signOnDate;
        })
        .map(function(record) {

            const start = new Date(
                record.signOnDate + "T00:00:00"
            );

            const end = record.signOffDate
                ? new Date(record.signOffDate + "T00:00:00")
                : new Date();

            return {
                start: Date.UTC(
                    start.getFullYear(),
                    start.getMonth(),
                    start.getDate()
                ),
                end: Date.UTC(
                    end.getFullYear(),
                    end.getMonth(),
                    end.getDate()
                )
            };
        })
        .filter(function(interval) {
            return interval.end >= interval.start;
        })
        .sort(function(a, b) {
            return a.start - b.start;
        });

    if (!intervals.length) return 0;

    let total = 0;
    let currentStart = intervals[0].start;
    let currentEnd = intervals[0].end;

    intervals.slice(1).forEach(function(interval) {

        if (interval.start <= currentEnd + 86400000) {
            currentEnd = Math.max(currentEnd, interval.end);
        } else {
            total += Math.floor(
                (currentEnd - currentStart) / 86400000
            ) + 1;

            currentStart = interval.start;
            currentEnd = interval.end;
        }
    });

    total += Math.floor(
        (currentEnd - currentStart) / 86400000
    ) + 1;

    return total;
}


// Report button
$("generateSeaServiceReport").addEventListener(
    "click",
    generateSeaServiceReport
);


// =====================================
// SEA SERVICE DISPLAY ENGINE
// =====================================

function calculateSeaService(startDate, endDate) {
    if (!startDate) return 0;

    const start = new Date(startDate + "T00:00:00");

    const end = endDate
        ? new Date(endDate + "T00:00:00")
        : new Date();

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        return 0;
    }

    if (end < start) return 0;

    // Inclusive calendar days
    return Math.floor(
        (Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) -
         Date.UTC(start.getFullYear(), start.getMonth(), start.getDate()))
        / 86400000
    ) + 1;
}

function displaySeaService() {
    if (!db) return;

    getAll(SEA_SERVICE_STORE, function(records) {

        const list = $("seaServiceList");
        const summary = $("seaServiceSummary");
        const searchInput = $("seaServiceSearch");

        if (!list || !summary || !searchInput) return;

        const search = searchInput.value.toLowerCase().trim();

        const filtered = records.filter(function(record) {

            return (
                (record.vesselName || "").toLowerCase().includes(search) ||
                (record.imoNumber || "").toLowerCase().includes(search) ||
                (record.shippingCompany || "").toLowerCase().includes(search) ||
                (record.seaRank || "").toLowerCase().includes(search) ||
                (record.vesselType || "").toLowerCase().includes(search)
            );

        });

        list.innerHTML = "";

        // Calculate total unique service days.
        // Overlapping contracts are counted only once.
        const intervals = records
            .filter(function(record) {
                return record.signOnDate;
            })
            .map(function(record) {
                const start = new Date(record.signOnDate + "T00:00:00");
                const end = record.signOffDate
                    ? new Date(record.signOffDate + "T00:00:00")
                    : new Date();

                return {
                    start: Date.UTC(
                        start.getFullYear(),
                        start.getMonth(),
                        start.getDate()
                    ),
                    end: Date.UTC(
                        end.getFullYear(),
                        end.getMonth(),
                        end.getDate()
                    )
                };
            })
            .filter(function(interval) {
                return Number.isFinite(interval.start) &&
                       Number.isFinite(interval.end) &&
                       interval.end >= interval.start;
            })
            .sort(function(a, b) {
                return a.start - b.start;
            });

        let totalDays = 0;
        let mergedEnd = null;

        intervals.forEach(function(interval) {

            if (mergedEnd === null || interval.start > mergedEnd + 86400000) {
                totalDays += Math.floor(
                    (interval.end - interval.start) / 86400000
                ) + 1;

                mergedEnd = interval.end;

            } else if (interval.end > mergedEnd) {

                totalDays += Math.floor(
                    (interval.end - mergedEnd) / 86400000
                );

                mergedEnd = interval.end;
            }
        });

        const years = Math.floor(totalDays / 365);
        const remainingDays = totalDays % 365;

        const months = Math.floor(remainingDays / 30);
        const days = remainingDays % 30;

        summary.innerHTML = "";

        const total = document.createElement("p");
        total.textContent = "Total Unique Sea Service: " + totalDays + " days";

        const duration = document.createElement("p");
        duration.textContent =
            "Approximate Duration: " +
            years + " years, " +
            months + " months, " +
            days + " days";

        const vesselCount = document.createElement("p");
        vesselCount.textContent = "Total Vessels: " + records.length;

        const activeCount = document.createElement("p");
        activeCount.textContent =
            "Currently Onboard: " +
            records.filter(function(r) {
                return !!r.signOnDate && !r.signOffDate;
            }).length;

        summary.append(total, duration, vesselCount, activeCount);

        if (!filtered.length) {
            list.innerHTML = "<p>No sea service records found.</p>";
            return;
        }

        filtered.forEach(function(record) {

            const item = document.createElement("div");
            item.className = "panel";

            const title = document.createElement("h3");
            title.textContent = record.vesselName || "Unnamed Vessel";

            const company = document.createElement("p");
            company.textContent =
                "Company: " + (record.shippingCompany || "N/A");

            const imo = document.createElement("p");
            imo.textContent =
                "IMO Number: " + (record.imoNumber || "N/A");

            const type = document.createElement("p");
            type.textContent =
                "Vessel Type: " + (record.vesselType || "N/A");

            const rank = document.createElement("p");
            rank.textContent =
                "Rank: " + (record.seaRank || "N/A");

            const signOn = document.createElement("p");
            signOn.textContent =
                "Sign-on Date: " + (record.signOnDate || "N/A");

            const signOff = document.createElement("p");
            signOff.textContent =
                "Sign-off Date: " + (record.signOffDate || "Currently Onboard");

            const service = document.createElement("p");
            service.textContent =
                "Service Duration: " +
                calculateSeaService(
                    record.signOnDate,
                    record.signOffDate
                ) + " days";

            const remarks = document.createElement("p");
            remarks.textContent =
                "Remarks: " + (record.remarks || "None");

            const status = document.createElement("span");
            status.className = "status";
            status.textContent = record.signOffDate
                ? "Completed"
                : "Currently Onboard";

            item.append(
                title,
                company,
                imo,
                type,
                rank,
                signOn,
                signOff,
                service,
                remarks,
                status
            );
            
// =====================================
// SEA SERVICE - VIEW ATTACHMENTS
// =====================================

if (
    Array.isArray(record.seaServiceFiles) &&
    record.seaServiceFiles.length > 0
) {

    const attachmentButton = document.createElement("button");

    attachmentButton.textContent =
        "📎 VIEW ATTACHMENTS (" +
        record.seaServiceFiles.length +
        ")";

    attachmentButton.className = "view-button";

    attachmentButton.onclick = function() {

        if (!isAuthenticated) {
            alert("Please unlock the application first.");
            return;
        }

        showTrainingAttachments(
            record.seaServiceFiles,
            "Sea Service Supporting Documents",
            record.id,
            "seaServiceFiles",
            SEA_SERVICE_STORE
        );

    };

    item.appendChild(attachmentButton);
}

            const editButton = document.createElement("button");
            editButton.textContent = "Edit";
            editButton.className = "edit-button";

            editButton.onclick = function() {
                editSeaService(record.id);
            };

            const deleteButton = document.createElement("button");
            deleteButton.textContent = "Delete";
            deleteButton.className = "delete-button";

            deleteButton.onclick = function() {
                deleteSeaService(record.id);
            };

            item.append(editButton, deleteButton);
            list.appendChild(item);

        });
    });
}

// =====================================
// SEA SERVICE - EDIT RECORD
// =====================================

function editSeaService(id) {
    if (!db) return;

    getAll(SEA_SERVICE_STORE, function(records) {

        const record = records.find(function(r) {
            return r.id === id;
        });

        if (!record) {
            alert("Sea service record not found.");
            return;
        }

        $("seaServiceId").value = record.id;
        $("vesselName").value = record.vesselName || "";
        $("imoNumber").value = record.imoNumber || "";
        $("vesselType").value = record.vesselType || "";
        $("shippingCompany").value = record.shippingCompany || "";
        $("seaRank").value = record.seaRank || "";
        $("signOnDate").value = record.signOnDate || "";
        $("signOffDate").value = record.signOffDate || "";
        $("seaServiceRemarks").value = record.remarks || "";

        $("saveSeaService").textContent = "Update Sea Service";
        $("cancelSeaServiceEdit").hidden = false;

        $("seaServiceForm").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    });
}

// =====================================
// SEA SERVICE - SECURE DELETE RECORD
// =====================================

function deleteSeaService(id) {

    if (!db || !isAuthenticated) {
        alert("Please unlock the application first.");
        return;
    }

    if (id === undefined || id === null || id === "") {
        alert("Invalid sea service record ID.");
        return;
    }

    const confirmed = confirm(
        "Are you sure you want to delete this sea service record?"
    );

    if (!confirmed) return;

    let tx;

    try {

        tx = secureTransaction(SEA_SERVICE_STORE, "readwrite");

        tx.objectStore(SEA_SERVICE_STORE).delete(id);

        tx.oncomplete = function() {
            alert("Sea service record deleted successfully.");
            displaySeaService();
        };

        tx.onerror = function() {
            alert("Unable to delete sea service record.");
        };

    } catch (error) {

        console.error("Sea service delete error:", error);
        alert("Unable to delete sea service record.");

    }
}


// =====================================
// SEA SERVICE - CANCEL EDIT
// =====================================

function cancelSeaServiceEdit() {

    $("seaServiceForm").reset();
    $("seaServiceId").value = "";

    $("saveSeaService").textContent = "Save Sea Service";
    $("cancelSeaServiceEdit").hidden = true;
}

// =====================================
// SEA SERVICE - SAVE / UPDATE WITH FILES
// =====================================

$("seaServiceForm").addEventListener("submit", function(e) {

    e.preventDefault();

    if (!db || !isAuthenticated) {
        alert("Please unlock the application first.");
        return;
    }

    const idValue = $("seaServiceId").value;

    const vesselName = $("vesselName").value.trim();
    const imoNumber = $("imoNumber").value.trim();
    const vesselType = $("vesselType").value;
    const shippingCompany = $("shippingCompany").value.trim();
    const seaRank = $("seaRank").value.trim();
    const signOnDate = $("signOnDate").value;
    const signOffDate = $("signOffDate").value;
    const remarks = $("seaServiceRemarks").value.trim();

    // Get selected attachments
    const selectedFiles = getSelectedFiles("seaServiceFiles");

    // Validate required fields
    if (
        !vesselName ||
        !vesselType ||
        !shippingCompany ||
        !seaRank ||
        !signOnDate
    ) {
        alert("Please complete all required fields.");
        return;
    }

    // Validate dates
    if (signOffDate && signOffDate < signOnDate) {
        alert("Sign-off date cannot be earlier than Sign-on date.");
        return;
    }

    // Validate file types and sizes
    if (!validateAttachments(selectedFiles)) {
        return;
    }

    // Retrieve existing records
    getAll(SEA_SERVICE_STORE, function(records) {

        const previous = idValue
            ? records.find(function(r) {
                return r.id === Number(idValue);
            })
            : null;

        if (idValue && !previous) {
            alert("Sea service record not found. Please refresh.");
            return;
        }

        // Preserve existing attachments
        const existingFiles =
            Array.isArray(previous?.seaServiceFiles)
                ? [...previous.seaServiceFiles]
                : [];

        // Build record
        const record = {

            vesselName: vesselName,
            imoNumber: imoNumber,
            vesselType: vesselType,
            shippingCompany: shippingCompany,
            seaRank: seaRank,

            signOnDate: signOnDate,
            signOffDate: signOffDate,

            remarks: remarks,

            seaServiceFiles: existingFiles,

            createdAt: previous?.createdAt ||
                new Date().toISOString(),

            updatedAt: new Date().toISOString()
        };

        // Append newly selected attachments
        selectedFiles.forEach(function(file) {

            record.seaServiceFiles.push({

                blob: file,
                fileName: file.name,
                fileType: file.type

            });

        });

        let tx;

        try {

            tx = secureTransaction(
                SEA_SERVICE_STORE,
                "readwrite"
            );

            const store = tx.objectStore(SEA_SERVICE_STORE);

            if (previous) {

                record.id = previous.id;
                store.put(record);

            } else {

                store.add(record);

            }

            tx.oncomplete = function() {

                alert(
                    previous
                        ? "Sea service record updated successfully."
                        : "Sea service record saved successfully."
                );

                cancelSeaServiceEdit();
                displaySeaService();

            };

            tx.onerror = function() {

                alert(
                    "Unable to save sea service: " +
                    (tx.error?.message || "Database error.")
                );

            };

            tx.onabort = function() {

                alert("Sea service save operation was cancelled.");

            };

        } catch (error) {

            console.error("Sea service save error:", error);

            alert("Unable to save sea service record.");

        }

    });

});



// =====================================
// SEA SERVICE - CANCEL BUTTON
// =====================================

$("cancelSeaServiceEdit").addEventListener("click", function() {
    cancelSeaServiceEdit();
});

// EDIT DOCUMENT


function editDocument(id) {

    getAll(DOCUMENT_STORE, function(records) {

        const record = records.find(r => r.id === id);
        if (!record) return;

        $("documentId").value = record.id;
        $("documentName").value = record.name || "";
        $("documentNumber").value = record.number || "";

        $("documentPlaceOfIssue").value =
            record.placeOfIssue || "";

        $("documentIssueDate").value =
            record.issueDate || "";

        $("documentExpirationDate").value =
            record.expirationDate || "";

        $("documentNoExpiration").checked =
            record.noExpiration === true;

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

    const tx = secureTransaction(DOCUMENT_STORE, "readwrite");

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
    const selectedFiles = getSelectedFiles("certificateFile");
const selectedCOPFiles = getSelectedFiles("copCertificateFile");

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

    if (!validateAttachments(selectedFiles)) {
    return;
}

if (copRequired && !validateAttachments(selectedCOPFiles)) {
    return;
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

    copCertificateFile: previous?.copCertificateFile || null,
    copFileName: previous?.copFileName || "",
    copFileType: previous?.copFileType || "",

    certificateFile: previous?.certificateFile || null,
    fileName: previous?.fileName || "",
    fileType: previous?.fileType || "",

    certificateFiles: getExistingAttachments(
        previous,
        "certificateFiles",
        "certificateFile",
        "fileName",
        "fileType"
    ),

    copCertificateFiles: copRequired
        ? getExistingAttachments(
            previous,
            "copCertificateFiles",
            "copCertificateFile",
            "copFileName",
            "copFileType"
        )
        : []
};


        if (previous) {
            record.id = previous.id;
        }

        selectedFiles.forEach(function(file) {
    record.certificateFiles.push({
        blob: file,
        fileName: file.name,
        fileType: file.type
    });
});

if (copRequired) {
    selectedCOPFiles.forEach(function(file) {
        record.copCertificateFiles.push({
            blob: file,
            fileName: file.name,
            fileType: file.type
        });
    });
}

        const tx = secureTransaction(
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
    
function createTrainingViewButton(blob, label) {

    const button = document.createElement("button");
    button.textContent = label || "View File";
    button.className = "view-button";
    button.type = "button";

    button.addEventListener("click", function() {

        if (!blob) {
            alert("File not found. Please check the saved certificate.");
            return;
        }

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

        const fileType = blob.type || "";

        if (fileType.startsWith("image/")) {

            viewer = document.createElement("img");
            viewer.src = url;

            viewer.style.cssText = `
                max-width: 100%;
                max-height: 100%;
                width: auto;
                height: auto;
                object-fit: contain;
            `;

        } else if (
            fileType === "application/pdf" ||
            blob instanceof Blob
        ) {

            viewer = document.createElement("iframe");
            viewer.src = url;

            viewer.style.cssText = `
                width: 100%;
                height: 100%;
                border: none;
                background: white;
            `;

        } else {

            URL.revokeObjectURL(url);
            alert("Unsupported file format.");
            return;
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

function showTrainingAttachments(attachments, title, recordId, field, storeName) {

    const targetStore = storeName || STORE_NAME;

    if (!Array.isArray(attachments) || !attachments.length) {
        alert("No attached files found.");
        return;
    }

    const preview = document.createElement("div");
    const urls = [];

    preview.style.cssText = `
        position: fixed;
        inset: 0;
        width: 100%;
        height: 100dvh;
        background: #050b14;
        z-index: 99999;
        padding: 65px 12px 20px;
        box-sizing: border-box;
        overflow-y: auto;
        color: white;
    `;

    function cleanupURLs() {
        urls.forEach(url => URL.revokeObjectURL(url));
        urls.length = 0;
    }

    function closeViewer() {
        cleanupURLs();
        preview.remove();
    }

    const close = document.createElement("button");
    close.textContent = "✕ CLOSE";

    close.style.cssText = `
        position: fixed;
        top: 12px;
        right: 15px;
        z-index: 100001;
        padding: 12px 18px;
        background: #b83232;
        color: white;
        border: none;
        border-radius: 10px;
        font-weight: bold;
    `;

    close.onclick = closeViewer;

    preview.appendChild(close);
    document.body.appendChild(preview);

    function getAttachments(record) {

        if (Array.isArray(record[field])) {
            return record[field];
        }

        // Legacy Training certificate
        if (field === "certificateFiles" && record.certificateFile) {
            return [{
                blob: record.certificateFile,
                fileName: record.fileName || "Certificate",
                fileType: record.fileType || ""
            }];
        }

        // Legacy COP certificate
        if (field === "copCertificateFiles" && record.copCertificateFile) {
            return [{
                blob: record.copCertificateFile,
                fileName: record.copFileName || "COP Certificate",
                fileType: record.copFileType || ""
            }];
        }

        // Legacy Document / Medical attachment
        if (field === "files" && record.file) {
            return [{
                blob: record.file,
                fileName: record.fileName || "Document / Medical File",
                fileType: record.fileType || ""
            }];
        }

        return [];
    }

    function clearLegacyFile(record) {

        if (field === "certificateFiles") {
            record.certificateFile = null;
            record.fileName = "";
            record.fileType = "";
        }

        if (field === "copCertificateFiles") {
            record.copCertificateFile = null;
            record.copFileName = "";
            record.copFileType = "";
        }

        if (field === "files") {
            record.file = null;
            record.fileName = "";
            record.fileType = "";
        }
    }

    function renderFiles(files) {

        cleanupURLs();

        preview.querySelectorAll(".viewer-content")
            .forEach(el => el.remove());

        const content = document.createElement("div");
        content.className = "viewer-content";

        const heading = document.createElement("h3");
        heading.textContent = title || "Document Viewer";
        heading.style.cssText = "color:white;margin:5px 0 10px;";
        content.appendChild(heading);

        const validFiles = files
            .map((file, index) => ({
                file,
                index
            }))
            .filter(item =>
                item.file &&
                item.file.blob instanceof Blob
            );

        const count = document.createElement("p");
        count.textContent = validFiles.length + " attached file(s)";
        count.style.color = "#b7c6d8";
        content.appendChild(count);

        if (!validFiles.length) {
            const empty = document.createElement("p");
            empty.textContent = "No attached files remaining.";
            content.appendChild(empty);
        }

        validFiles.forEach(function(item, displayIndex) {

            const file = item.file;
            const originalIndex = item.index;
            const blob = file.blob;
            const url = URL.createObjectURL(blob);

            urls.push(url);

            const card = document.createElement("div");

            card.style.cssText = `
                background: #101d2d;
                border: 1px solid #263b52;
                border-radius: 12px;
                padding: 12px;
                margin: 15px 0;
            `;

            const name = document.createElement("p");
            name.textContent =
                file.fileName || "File " + (displayIndex + 1);

            name.style.cssText = `
                color: white;
                font-weight: bold;
                overflow-wrap: anywhere;
            `;

            card.appendChild(name);

            const type = (
                blob.type ||
                file.fileType ||
                ""
            ).toLowerCase();

            if (type.startsWith("image/")) {

                const controls = document.createElement("div");

                controls.style.cssText = `
                    display: flex;
                    justify-content: center;
                    gap: 8px;
                    margin: 10px 0;
                    flex-wrap: wrap;
                `;

                const imageArea = document.createElement("div");

                imageArea.style.cssText = `
                    width: 100%;
                    max-height: 75vh;
                    overflow: auto;
                    background: #263444;
                    border-radius: 8px;
                    text-align: center;
                `;

                const img = document.createElement("img");
                img.src = url;

                let zoom = 1;

                img.style.cssText = `
                    display: block;
                    width: 100%;
                    height: auto;
                    max-width: none;
                    margin: 0 auto;
                    transform-origin: top center;
                `;

                const zoomLabel = document.createElement("span");

                zoomLabel.textContent = "100%";
                zoomLabel.style.cssText =
                    "color:white;align-self:center;";

                function updateZoom() {
                    img.style.width = (zoom * 100) + "%";
                    zoomLabel.textContent =
                        Math.round(zoom * 100) + "%";
                }

                function makeZoomButton(label, action) {

                    const button = document.createElement("button");
                    button.textContent = label;

                    button.style.cssText = `
                        padding: 9px 15px;
                        background: #243d59;
                        color: white;
                        border: none;
                        border-radius: 8px;
                    `;

                    button.onclick = action;
                    return button;
                }

                controls.appendChild(
                    makeZoomButton("−", function() {
                        zoom = Math.max(0.5, zoom - 0.25);
                        updateZoom();
                    })
                );

                controls.appendChild(zoomLabel);

                controls.appendChild(
                    makeZoomButton("+", function() {
                        zoom = Math.min(3, zoom + 0.25);
                        updateZoom();
                    })
                );

                controls.appendChild(
                    makeZoomButton("FIT", function() {
                        zoom = 1;
                        updateZoom();
                        imageArea.scrollTop = 0;
                        imageArea.scrollLeft = 0;
                    })
                );

                imageArea.appendChild(img);

                card.appendChild(controls);
                card.appendChild(imageArea);

            } else if (
                type === "application/pdf" ||
                (file.fileName || "").toLowerCase().endsWith(".pdf")
            ) {

                const frame = document.createElement("iframe");
                frame.src = url;

                frame.style.cssText = `
                    width: 100%;
                    height: 75vh;
                    border: none;
                    background: white;
                    border-radius: 8px;
                `;

                card.appendChild(frame);

            } else {

                const message = document.createElement("p");
                message.textContent =
                    "Preview not supported for this file type.";

                card.appendChild(message);
            }

            // Individual file deletion
            const deleteButton = document.createElement("button");

            deleteButton.textContent = "🗑 DELETE THIS FILE";

            deleteButton.style.cssText = `
                width: 100%;
                padding: 12px;
                margin-top: 12px;
                background: #b83232;
                color: white;
                border: none;
                border-radius: 8px;
                font-weight: bold;
            `;

            deleteButton.onclick = function() {

                if (!recordId || !field) {
                    alert("Unable to identify this attachment.");
                    return;
                }

                if (!confirm(
                    "Delete " +
                    (file.fileName || "this file") +
                    " permanently?"
                )) {
                    return;
                }

                deleteButton.disabled = true;
                deleteButton.textContent = "Deleting...";

                let failureShown = false;

                function showDeleteError(message) {
                    if (failureShown) return;

                    failureShown = true;
                    alert(message);

                    deleteButton.disabled = false;
                    deleteButton.textContent =
                        "🗑 DELETE THIS FILE";
                }

                let tx;

                try {
                    tx = secureTransaction(targetStore, "readwrite");

                    const store = tx.objectStore(targetStore);
                    const request = store.get(recordId);

                    request.onsuccess = function() {

                        const record = request.result;

                        if (!record) {
                            showDeleteError("Record no longer exists.");
                            tx.abort();
                            return;
                        }

                        if (Array.isArray(record[field])) {

                            if (
                                originalIndex < 0 ||
                                originalIndex >= record[field].length
                            ) {
                                showDeleteError(
                                    "Attachment not found. Please reopen the viewer."
                                );

                                tx.abort();
                                return;
                            }

                            record[field].splice(originalIndex, 1);

                            if (record[field].length === 0) {
                                clearLegacyFile(record);
                            }

                        } else {

                            // Legacy single-file record
                            clearLegacyFile(record);
                        }

                        store.put(record);
                    };

                    request.onerror = function() {
                        showDeleteError(
                            "Unable to retrieve the record."
                        );
                    };

                    tx.oncomplete = function() {

                    
                        
                 // Refresh the correct category
if (targetStore === STORE_NAME) {
    displayTrainings();

} else if (targetStore === DOCUMENT_STORE) {
    displayDocuments();

} else if (targetStore === MEDICAL_STORE) {
    displayMedicalRecords();

} else if (targetStore === SEA_SERVICE_STORE) {
    displaySeaService();
}
                        

                        // Reload updated record
                        const refreshTx = secureTransaction(
                            targetStore,
                            "readonly"
                        );

                        const refreshRequest =
                            refreshTx.objectStore(targetStore).get(recordId);

                        refreshRequest.onsuccess = function() {

                            if (!refreshRequest.result) {
                                alert("Record no longer exists.");
                                closeViewer();
                                return;
                            }

                            const updatedFiles =
                                getAttachments(refreshRequest.result);

                            renderFiles(updatedFiles);
                        };

                        refreshRequest.onerror = function() {
                            alert("Unable to refresh attachments.");
                        };
                    };

                    tx.onerror = function() {
                        showDeleteError(
                            "Unable to delete attachment."
                        );
                    };

                    tx.onabort = function() {
                        if (!failureShown) {
                            showDeleteError(
                                "Delete operation was cancelled."
                            );
                        }
                    };

                } catch (error) {
                    showDeleteError(
                        "Unable to start delete operation: " + error.message
                    );
                }
            };

            card.appendChild(deleteButton);
            content.appendChild(card);
        });

        preview.appendChild(content);
    }

    // Load latest record from IndexedDB
    if (recordId && field) {

        try {

            const tx = secureTransaction(targetStore, "readonly");
            const request = tx.objectStore(targetStore).get(recordId);

            request.onsuccess = function() {

                if (!request.result) {
                    alert("Record not found.");
                    closeViewer();
                    return;
                }

                const latestFiles = getAttachments(request.result);
                renderFiles(latestFiles);
            };

            request.onerror = function() {
                alert("Unable to load attachments.");
                closeViewer();
            };

        } catch (error) {
            alert("Unable to open attachment viewer: " + error.message);
            closeViewer();
        }

    } else {
        renderFiles(attachments);
    }
}


function deleteTrainingAttachment(id, field, index) {

    const fileType = field === "certificateFiles"
        ? "Training Certificate"
        : "COP Certificate";

    if (!confirm("Delete this " + fileType + " attachment?")) {
        return;
    }

    const tx = secureTransaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(id);

    request.onsuccess = function() {

        const record = request.result;

        if (!record) {
            alert("Training record not found.");
            return;
        }

        if (Array.isArray(record[field])) {

            if (index < 0 || index >= record[field].length) {
                alert("Attachment not found.");
                return;
            }

            record[field].splice(index, 1);

            // Keep legacy fields synchronized
            const firstFile = record[field][0] || null;

            if (field === "certificateFiles") {
                record.certificateFile = firstFile
                    ? firstFile.blob : null;
                record.fileName = firstFile
                    ? firstFile.fileName : "";
                record.fileType = firstFile
                    ? firstFile.fileType : "";
            }

            if (field === "copCertificateFiles") {
                record.copCertificateFile = firstFile
                    ? firstFile.blob : null;
                record.copFileName = firstFile
                    ? firstFile.fileName : "";
                record.copFileType = firstFile
                    ? firstFile.fileType : "";
            }

        } else {

            // Legacy single-file record
            if (field === "certificateFiles") {
                record.certificateFile = null;
                record.fileName = "";
                record.fileType = "";
            }

            if (field === "copCertificateFiles") {
                record.copCertificateFile = null;
                record.copFileName = "";
                record.copFileType = "";
            }
        }

        store.put(record);
    };

    tx.oncomplete = function() {
        displayTrainings();
        alert("Attachment deleted successfully.");
    };

    tx.onerror = function() {
        alert("Unable to delete attachment.");
    };
}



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

            const hasCOP = r.copRequired === true ||
                r.copStatus === "With COP";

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

            const certificateAttachments =
                Array.isArray(r.certificateFiles) && r.certificateFiles.length
                    ? r.certificateFiles
                    : (r.certificateFile ? [{
                        blob: r.certificateFile,
                        fileName: r.fileName || "Certificate",
                        fileType: r.fileType || ""
                    }] : []);

            

if (certificateAttachments.length) {

    const viewCertificate = document.createElement("button");
    viewCertificate.textContent =
        "View File (" + certificateAttachments.length + ")";

    viewCertificate.className = "view-button";

    viewCertificate.onclick = function() {
        showTrainingAttachments(
    certificateAttachments,
    r.trainingName,
    r.id,
    "certificateFiles",
    STORE_NAME
);
    };

    card.appendChild(viewCertificate);
}
            


            const copAttachments =
                Array.isArray(r.copCertificateFiles) && r.copCertificateFiles.length
                    ? r.copCertificateFiles
                    : (r.copCertificateFile ? [{
                        blob: r.copCertificateFile,
                        fileName: r.copFileName || "COP Certificate",
                        fileType: r.copFileType || ""
                    }] : []);

            
        
if (hasCOP && copAttachments.length) {

    const viewCOP = document.createElement("button");
    viewCOP.textContent =
        "View COP File (" + copAttachments.length + ")";

    viewCOP.className = "view-button";

    viewCOP.onclick = function() {
        showTrainingAttachments(
    copAttachments,
    r.trainingName + " - COP",
    r.id,
    "copCertificateFiles",
    STORE_NAME
);
    };

    card.appendChild(viewCOP);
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
// CANCEL TRAINING EDIT

cancelEdit.addEventListener("click", function() {
    resetForm();
});

function deleteTraining(id) {
    if (!confirm("Delete this training record?")) return;

    const tx = secureTransaction(STORE_NAME, "readwrite");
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

            const category = document.createElement("p");
            category.textContent =
                "Category: " + (item.category || "Training Certificate");

            const oldDate = document.createElement("p");
            oldDate.textContent =
                "Previous Expiration: " + item.previousExpiry;

            const newDate = document.createElement("p");
            newDate.textContent =
                "New Expiration: " + item.newExpiry;

            const date = document.createElement("p");
            date.textContent =
                "Renewal Date: " + item.renewalDate;

            card.append(
                title,
                category,
                oldDate,
                newDate,
                date
            );

            renewalHistory.appendChild(card);
        });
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

// RECURSIVE BACKUP ENCODER
async function encodeValue(value) {

    if (value instanceof Blob) {
        return {
            __maritimeBlob: true,
            data: await blobToDataURL(value)
        };
    }

    if (Array.isArray(value)) {
        return Promise.all(value.map(encodeValue));
    }

    if (value && typeof value === "object") {
        const result = {};

        for (const key of Object.keys(value)) {
            result[key] = await encodeValue(value[key]);
        }

        return result;
    }

    return value;
}


// CONVERT ALL RECORD ATTACHMENTS FOR BACKUP
async function encodeRecords(records, fileFields) {
    return Promise.all(
        records.map(async function(record) {
            return await encodeValue(record);
        })
    );
}

// RECURSIVE RESTORE DECODER
function decodeValue(value) {

    if (Array.isArray(value)) {
        return value.map(decodeValue);
    }

    if (value && typeof value === "object") {

        if (value.__maritimeBlob === true) {
            return dataURLToBlob(value.data);
        }

        const result = {};

        for (const key of Object.keys(value)) {
            result[key] = decodeValue(value[key]);
        }

        return result;
    }

    return value;
}


// RESTORE RECORD ATTACHMENTS
function decodeRecords(records, fileFields) {

    return records.map(function(record) {

        const copy = decodeValue(record);

        // SUPPORT OLD BACKUP FORMAT
        for (const field of (fileFields || [])) {

            if (
                typeof copy[field] === "string" &&
                copy[field].startsWith("data:")
            ) {
                copy[field] = dataURLToBlob(copy[field]);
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
        backupVersion: 4,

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

        const tx = secureTransaction(stores, "readwrite");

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
        // AUTO REFRESH FILE STORAGE

if (targetSection === "archiveSection") {
    displayArchive();
}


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

    const selectedFiles = Array.from($("medicalFile").files);

    const invalidFile = selectedFiles.find(function(file) {
        const allowed =
            file.type === "application/pdf" ||
            file.type.startsWith("image/");

        return !allowed || file.size > 10 * 1024 * 1024;
    });

    if (invalidFile) {
        alert("Medical files must be PDF or images up to 10 MB each.");
        return;
    }

    const id = $("medicalId").value;
    const noExpiration = $("medicalNoExpiration").checked;

    getAll(MEDICAL_STORE, function(records) {

        const previous = id
            ? records.find(r => r.id === Number(id))
            : null;

        const newExpiration = noExpiration
            ? ""
            : $("medicalExpirationDate").value;

        const previousFiles = Array.isArray(previous?.files)
            ? previous.files
            : (previous?.file ? [{
                blob: previous.file,
                fileName: previous.fileName || "Medical File",
                fileType: previous.fileType || ""
            }] : []);

        const newFiles = selectedFiles.map(function(file) {
            return {
                blob: file,
                fileName: file.name,
                fileType: file.type
            };
        });

        const medicalFiles = selectedFiles.length
            ? previousFiles.concat(newFiles)
            : previousFiles;

        const record = {
            name: $("medicalName").value.trim(),
            number: $("medicalNumber").value.trim(),
            hospital: $("medicalHospital").value.trim(),
            issueDate: $("medicalIssueDate").value,
            noExpiration: noExpiration,
            expirationDate: newExpiration,

            files: medicalFiles,

            file: medicalFiles.length
                ? medicalFiles[0].blob
                : null,

            fileName: medicalFiles.length
                ? medicalFiles[0].fileName
                : "",

            fileType: medicalFiles.length
                ? medicalFiles[0].fileType
                : "",

            dateAdded: previous?.dateAdded || new Date().toISOString()
        };

        if (previous) {
            record.id = previous.id;
        }

        const tx = secureTransaction(
            previous
                ? [MEDICAL_STORE, HISTORY_STORE]
                : [MEDICAL_STORE],
            "readwrite"
        );

        const store = tx.objectStore(MEDICAL_STORE);

        if (previous) {
            store.put(record);

            if (
                previous.expirationDate &&
                newExpiration &&
                previous.expirationDate !== newExpiration
            ) {
                tx.objectStore(HISTORY_STORE).add({
                    trainingName: record.name,
                    category: "Medical",
                    previousExpiry: previous.expirationDate,
                    newExpiry: newExpiration,
                    renewalDate: new Date().toISOString().split("T")[0]
                });
            }

        } else {
            store.add(record);
        }

        tx.oncomplete = function() {
            medicalForm.reset();
            $("medicalId").value = "";
            $("saveMedicalButton").textContent = "Save Medical Record";

            displayMedicalRecords();
            updateDashboard();

            if (typeof displayRenewalHistory === "function") {
                displayRenewalHistory();
            }

            alert(previous
                ? "Medical record updated successfully!"
                : "Medical record saved successfully!");
        };

        tx.onerror = function() {
            alert("Unable to save medical record.");
        };
    });
});
     
            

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

        $("medicalHospital").value =
            record.hospital || "";

        $("medicalIssueDate").value =
            record.issueDate || "";

        $("medicalExpirationDate").value =
            record.expirationDate || "";

        $("medicalNoExpiration").checked =
            record.noExpiration === true;

        $("medicalFile").value = "";

        $("saveMedicalButton").textContent = "Update Medical Record";
        cancelMedicalEdit.hidden = false;

        medicalForm.scrollIntoView({
            behavior: "smooth"
        });
    });
}


function displayMedicalRecords(searchText = "") {

    getAll(MEDICAL_STORE, function(records) {

        const list = $("medicalList");
        const search = searchText.toLowerCase();

        const filtered = records.filter(function(record) {

            const files = Array.isArray(record.files)
                ? record.files
                : (record.file ? [{
                    fileName: record.fileName || ""
                }] : []);

            return (
                (record.name || "").toLowerCase().includes(search) ||
                (record.number || "").toLowerCase().includes(search) ||
                (record.hospital || "").toLowerCase().includes(search) ||
                files.some(file =>
                    (file.fileName || "").toLowerCase().includes(search)
                )
            );
        });

        if (!filtered.length) {
            list.innerHTML = "<p>No medical records found.</p>";
            return;
        }

        list.innerHTML = "";

        filtered.forEach(function(record) {

            const card = document.createElement("div");
            card.className = "record-card";

            const attachments = Array.isArray(record.files)
                ? record.files
                : (record.file ? [{
                    blob: record.file,
                    fileName: record.fileName || "Medical File",
                    fileType: record.fileType || ""
                }] : []);

            const expirationText = record.noExpiration
                ? "N/A - No Expiration Date"
                : (record.expirationDate || "Not specified");

            const status = record.noExpiration
                ? "No Expiration"
                : (!record.expirationDate
                    ? "Not specified"
                    : (new Date(record.expirationDate + "T23:59:59") < new Date()
                        ? "Expired"
                        : "Valid"));

            const heading = document.createElement("h3");
            heading.textContent = record.name || "";
            card.appendChild(heading);

            function addMedicalInfo(label, value) {
                const paragraph = document.createElement("p");
                const strong = document.createElement("strong");

                strong.textContent = label + ": ";
                paragraph.appendChild(strong);
                paragraph.appendChild(
                    document.createTextNode(value || "N/A")
                );

                card.appendChild(paragraph);
            }

            addMedicalInfo("Reference Number", record.number);
            addMedicalInfo("Hospital / Clinic", record.hospital);
            addMedicalInfo("Issue Date", record.issueDate);
            addMedicalInfo("Expiration Date", expirationText);
            addMedicalInfo("Status", status);
            addMedicalInfo("Attachments", String(attachments.length));

            const actions = document.createElement("div");
            actions.className = "medical-actions";

            
if (attachments.length) {

    const viewButton = document.createElement("button");

    viewButton.textContent =
        "View File (" + attachments.length + ")";

    viewButton.className = "view-button";

   viewButton.addEventListener("click", function() {

    showTrainingAttachments(
        attachments,
        record.name + " - Medical",
        record.id,
        "files",
        MEDICAL_STORE
    );

});

    actions.appendChild(viewButton);
}
            

            const editButton = document.createElement("button");
            editButton.textContent = "Edit";

            editButton.addEventListener("click", function() {
                editMedical(record.id);
            });

            actions.appendChild(editButton);

            const deleteButton = document.createElement("button");
            deleteButton.textContent = "Delete";

            deleteButton.addEventListener("click", function() {
                deleteMedical(record.id);
            });

            actions.appendChild(deleteButton);

            card.appendChild(actions);
            list.appendChild(card);
        });
    });
}


// DELETE MEDICAL RECORD

function deleteMedical(id) {

    if (!confirm(
        "Are you sure you want to delete this medical record?"
    )) return;

    const tx = secureTransaction(MEDICAL_STORE, "readwrite");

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

  
// CANCEL MEDICAL EDIT
cancelMedicalEdit.addEventListener("click", function() {

    medicalForm.reset();

    $("medicalId").value = "";

    $("saveMedicalButton").textContent = "Save Medical Record";

    cancelMedicalEdit.hidden = true;

});

  
// SEARCH MEDICAL RECORDS

document.getElementById("medicalSearch").addEventListener("input", function() {
    displayMedicalRecords(this.value);
});


// =====================================
// FILE STORAGE / ARCHIVE
// =====================================

const archiveSearch = document.getElementById("archiveSearch");
const archiveFilter = document.getElementById("archiveFilter");

function displayArchive() {

    if (!db) return;

    return Promise.all([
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

    const certificateAttachments =
        Array.isArray(r.certificateFiles) &&
        r.certificateFiles.length
            ? r.certificateFiles
            : (r.certificateFile ? [{
                blob: r.certificateFile,
                fileName: r.fileName || "Certificate",
                fileType: r.fileType || ""
            }] : []);

    if (certificateAttachments.length) {
        files.push({
            title: r.trainingName,
            category: "Training Certificate",
            attachments: certificateAttachments,
            expirationDate: r.expirationDate,
            renewed: history.some(h =>
                h.trainingName === r.trainingName &&
                h.newExpiry === r.expirationDate
            )
        });
    }

    const copAttachments =
        Array.isArray(r.copCertificateFiles) &&
        r.copCertificateFiles.length
            ? r.copCertificateFiles
            : (r.copCertificateFile ? [{
                blob: r.copCertificateFile,
                fileName: r.copFileName || "COP Certificate",
                fileType: r.copFileType || ""
            }] : []);

    if (r.copRequired && copAttachments.length) {
        files.push({
            title: r.trainingName + " - COP",
            category: "COP Certificate",
            attachments: copAttachments,
            expirationDate: r.copExpirationDate || r.expirationDate,
            renewed: false
        });
    }

});

        
documents.forEach(function(r) {

    const documentAttachments =
        Array.isArray(r.files) && r.files.length
            ? r.files
            : (r.file ? [{
                blob: r.file,
                fileName: r.fileName || "Document",
                fileType: r.fileType || ""
            }] : []);

    if (documentAttachments.length) {
        files.push({
            title: r.name,
            category: "Document / ID",
            attachments: documentAttachments,
            expirationDate: r.expirationDate,
            renewed: false
        });
    }

});


        
medical.forEach(function(r) {

    const medicalAttachments =
        Array.isArray(r.files) && r.files.length
            ? r.files
            : (r.file ? [{
                blob: r.file,
                fileName: r.fileName || "Medical Document",
                fileType: r.fileType || ""
            }] : []);

    if (medicalAttachments.length) {

        files.push({
            title: r.name,
            category: "Medical",
            attachments: medicalAttachments,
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
    (file.fileName || "").toLowerCase().includes(search) ||
    (file.category || "").toLowerCase().includes(search) ||
    (file.attachments || []).some(function(attachment) {
        return (attachment.fileName || "")
            .toLowerCase()
            .includes(search);
    });
    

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

    const attachments = Array.isArray(file.attachments)
        ? file.attachments
        : [{
            blob: file.file,
            fileName: file.fileName || "Attachment",
            fileType: file.fileType || ""
        }];

    const fileCount = document.createElement("p");
    fileCount.textContent =
        "Total Attachments: " + attachments.length;

    item.append(title, category, fileCount);

    const viewButton = document.createElement("button");
    viewButton.textContent = "VIEW FILE";

    viewButton.onclick = function() {

        const preview = document.createElement("div");

        preview.style.cssText = `
            position: fixed;
            inset: 0;
            width: 100%;
            height: 100dvh;
            background: #050b14;
            z-index: 99999;
            overflow-y: auto;
            padding: 75px 12px 25px;
            box-sizing: border-box;
        `;

        const closeButton = document.createElement("button");
        closeButton.textContent = "✕ CLOSE";

        closeButton.style.cssText = `
            position: fixed;
            top: 15px;
            right: 15px;
            z-index: 100000;
            padding: 12px 18px;
            background: #b83232;
            color: white;
            border: none;
            border-radius: 10px;
            font-size: 14px;
        `;

        
closeButton.onclick = function() {

    preview.querySelectorAll("img, iframe").forEach(function(el) {
        if (el.src && el.src.startsWith("blob:")) {
            URL.revokeObjectURL(el.src);
        }
    });

    preview.remove();
};
        

        const heading = document.createElement("h2");
        heading.textContent = file.title || "Attachments";
        heading.style.color = "#ffffff";

        preview.append(closeButton, heading);

        attachments.forEach(function(attachment, index) {

            const blob = attachment.blob instanceof Blob
                ? attachment.blob
                : new Blob([attachment.blob], {
                    type: attachment.fileType || "application/octet-stream"
                });

            const url = URL.createObjectURL(blob);

            const section = document.createElement("div");
            section.style.cssText = `
                margin: 18px 0;
                padding: 12px;
                background: #142337;
                border-radius: 12px;
            `;

            const name = document.createElement("p");
            name.textContent =
                (index + 1) + ". " +
                (attachment.fileName || "Attachment");

            name.style.cssText = `
                color: #ffffff;
                font-weight: bold;
                overflow-wrap: anywhere;
            `;

            const type = (
                attachment.fileType ||
                blob.type ||
                ""
            ).toLowerCase();

            let viewer;

            
if (type.startsWith("image/")) {

    const imageContainer = document.createElement("div");

    const controls = document.createElement("div");

    controls.style.cssText = `
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        margin: 12px 0;
    `;

    let zoom = 1;

    const zoomLabel = document.createElement("span");
    zoomLabel.textContent = "100%";
    zoomLabel.style.cssText = `
        color: white;
        font-weight: bold;
        min-width: 48px;
        text-align: center;
    `;

    viewer = document.createElement("img");
    viewer.src = url;

    viewer.style.cssText = `
        display: block;
        width: 100%;
        height: auto;
        max-width: none;
        object-fit: contain;
        border-radius: 8px;
        margin: 0 auto;
    `;

    const imageArea = document.createElement("div");

    imageArea.style.cssText = `
        width: 100%;
        max-height: 75vh;
        overflow: auto;
        background: #263444;
        border-radius: 8px;
        text-align: center;
    `;

    function updateZoom() {

        viewer.style.width = (zoom * 100) + "%";

        zoomLabel.textContent =
            Math.round(zoom * 100) + "%";
    }

    function makeZoomButton(label, action) {

        const button = document.createElement("button");

        button.textContent = label;

        button.style.cssText = `
            padding: 10px 18px;
            background: #243d59;
            color: white;
            border: 1px solid #526b86;
            border-radius: 8px;
            font-weight: bold;
        `;

        button.onclick = action;

        return button;
    }

    controls.appendChild(
        makeZoomButton("−", function() {
            zoom = Math.max(0.5, zoom - 0.25);
            updateZoom();
        })
    );

    controls.appendChild(zoomLabel);

    controls.appendChild(
        makeZoomButton("+", function() {
            zoom = Math.min(3, zoom + 0.25);
            updateZoom();
        })
    );

    controls.appendChild(
        makeZoomButton("FIT", function() {
            zoom = 1;
            updateZoom();

            imageArea.scrollTop = 0;
            imageArea.scrollLeft = 0;
        })
    );

    imageArea.appendChild(viewer);

    imageContainer.append(controls, imageArea);

    viewer = imageContainer;

} else if (
    type === "application/pdf" ||

                (attachment.fileName || "").toLowerCase().endsWith(".pdf")
            ) {

                viewer = document.createElement("iframe");
                viewer.src = url;

                viewer.style.cssText = `
                    width: 100%;
                    height: 75vh;
                    border: none;
                    background: white;
                    border-radius: 8px;
                `;

            } else {

                viewer = document.createElement("p");
                viewer.textContent = "Preview unavailable for this file type.";
                viewer.style.color = "#ffffff";
            }

            section.append(name, viewer);
            preview.appendChild(section);

        });

        document.body.appendChild(preview);
    };

    const downloadButton = document.createElement("button");
    downloadButton.textContent = "DOWNLOAD";

    downloadButton.onclick = function() {

        if (!window.Native ||
            typeof Native.saveBinaryFile !== "function") {
            alert("Native download function is unavailable.");
            return;
        }

        let index = 0;

        function downloadNext() {

            if (index >= attachments.length) {
                alert("All files have been processed.");
                return;
            }

            const attachment = attachments[index];

            const blob = attachment.blob instanceof Blob
                ? attachment.blob
                : new Blob([attachment.blob], {
                    type: attachment.fileType || "application/octet-stream"
                });

            const reader = new FileReader();

            reader.onload = function() {

                try {

                    const base64Data = reader.result.split(",")[1];

                    const result = Native.saveBinaryFile(
                        attachment.fileName || "attachment_" + (index + 1),
                        base64Data,
                        blob.type || attachment.fileType || "application/octet-stream"
                    );

                    if (result.startsWith("failed:")) {
                        alert("Download failed: " + result);
                        return;
                    }

                    index++;
                    downloadNext();

                } catch (error) {
                    alert("Download error: " + error.message);
                }
            };

            reader.onerror = function() {
                alert("Unable to read file.");
            };

            reader.readAsDataURL(blob);
        }

        downloadNext();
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


// UPDATE ARCHIVE DATA BUTTON

const updateArchiveButton = document.getElementById("updateArchiveButton");

if (updateArchiveButton) {

    updateArchiveButton.addEventListener("click", function() {

    updateArchiveButton.disabled = true;
    updateArchiveButton.textContent = "UPDATING...";

    displayArchive()
        .then(function() {
            updateArchiveButton.textContent = "✓ UPDATED";
        })
        .catch(function(error) {
            console.error("Update error:", error);
            alert("Unable to update File Storage.");
            updateArchiveButton.textContent = "UPDATE FAILED";
        })
        .finally(function() {
            updateArchiveButton.disabled = false;
        });

});
}

// =====================================
// MARITIME SECURE LOGIN SYSTEM
// =====================================

const AUTH_KEY = "maritime_admin_secure_v1";
const SESSION_KEY = "maritime_authenticated_session_v2";

const authOverlayEl = $("authOverlay");
const loginFormEl = $("loginForm");
const setupFormEl = $("setupForm");
const loginErrorEl = $("loginError");
const setupErrorEl = $("setupError");
const passwordToggleEl = $("toggleLoginPassword");

let isAuthenticated = false;
let lastActivityAt = Date.now();
let inactivityTimer = null;
let failedLoginAttempts = 0;
let loginBlockedUntil = 0;

const INACTIVITY_TIMEOUT_MS = 2 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCKOUT_MS = 30 * 1000;



// =====================================
// SESSION MANAGEMENT - 2 MIN AUTO LOGOUT
// =====================================

function startInactivityTimer() {
    clearTimeout(inactivityTimer);

    if (!isAuthenticated) return;

    const elapsed = Date.now() - lastActivityAt;
    const remaining = INACTIVITY_TIMEOUT_MS - elapsed;

    if (remaining <= 0) {
        lockApplication("Session expired due to inactivity.");
        return;
    }

    inactivityTimer = setTimeout(function() {
        lockApplication("Session expired due to inactivity.");
    }, remaining);
}


function recordUserActivity() {
    if (!isAuthenticated) return;

    lastActivityAt = Date.now();

    startInactivityTimer();
}


function attachProtectedActivityListeners() {
    ["click", "keydown", "touchstart", "scroll"].forEach(function(type) {
        document.addEventListener(type, recordUserActivity, {
            passive: true
        });
    });
}



// =====================================
// LOCK APPLICATION
// =====================================

function lockApplication(message) {
    clearTimeout(inactivityTimer);

    isAuthenticated = false;

    try {
        localStorage.removeItem(SESSION_KEY);
    } catch (error) {
        console.error("Session clearing error:", error);
    }

    authOverlayEl.style.display = "flex";

    const savedAdmin = localStorage.getItem(AUTH_KEY);

    showAuthMode(savedAdmin ? "login" : "setup");

    loginFormEl.reset();
    setupFormEl.reset();

    if (message) {
        loginErrorEl.textContent = message;
    }
}

// =====================================
// RESTORE SESSION
// =====================================

function restoreAuthenticatedSession() {

    try {
        const savedSession = JSON.parse(
            localStorage.getItem(SESSION_KEY) || "null"
        );

        const savedAdmin = localStorage.getItem(AUTH_KEY);

        if (
            savedSession &&
            savedSession.active === true &&
            savedAdmin &&
            savedSession.lastActivity &&
            Date.now() - savedSession.lastActivity < INACTIVITY_TIMEOUT_MS
        ) {

            isAuthenticated = true;

            // Preserve original activity timestamp
            lastActivityAt = savedSession.lastActivity;

            authOverlayEl.style.display = "none";

            startInactivityTimer();

            refreshProtectedViews();

            return true;
        }

    } catch (error) {
        console.error("Session restoration error:", error);
    }

    lockApplication();

    return false;
}


function saveAuthenticatedSession() {
    if (!isAuthenticated) return;

    try {
        localStorage.setItem(SESSION_KEY, JSON.stringify({
            active: true,
            lastActivity: lastActivityAt
        }));
    } catch (error) {
        console.error("Session save error:", error);
    }
}



// =====================================
// PASSWORD HASHING - PBKDF2 SHA-256
// =====================================

function authToBase64(buffer) {
    return btoa(
        String.fromCharCode(...new Uint8Array(buffer))
    );
}

function authFromBase64(value) {
    return Uint8Array.from(
        atob(value),
        character => character.charCodeAt(0)
    );
}

async function hashAdminPassword(password, salt) {

    if (!window.crypto || !window.crypto.subtle) {
        throw new Error(
            "Secure password storage is unavailable."
        );
    }

    const encoder = new TextEncoder();

    const keyMaterial = await crypto.subtle.importKey(
        "raw",
        encoder.encode(password),
        "PBKDF2",
        false,
        ["deriveBits"]
    );

    const hash = await crypto.subtle.deriveBits(
        {
            name: "PBKDF2",
            salt: authFromBase64(salt),
            iterations: 310000,
            hash: "SHA-256"
        },
        keyMaterial,
        256
    );

    return authToBase64(hash);
}


// =====================================
// PASSWORD COMPARISON
// =====================================

function comparePasswordHashes(a, b) {

    if (a.length !== b.length) return false;

    let difference = 0;

    for (let i = 0; i < a.length; i++) {
        difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }

    return difference === 0;
}


// =====================================
// SHOW LOGIN OR SETUP
// =====================================

function showAuthMode(mode) {

    if (mode === "setup") {
        loginFormEl.hidden = true;
        setupFormEl.hidden = false;
    } else {
        setupFormEl.hidden = true;
        loginFormEl.hidden = false;
    }

    loginErrorEl.textContent = "";
    setupErrorEl.textContent = "";
}


// =====================================
// UNLOCK APPLICATION
// =====================================

function unlockApplication() {

    isAuthenticated = true;

    failedLoginAttempts = 0;
    loginBlockedUntil = 0;

    authOverlayEl.style.display = "none";

    loginFormEl.reset();
    setupFormEl.reset();

    lastActivityAt = Date.now();

    saveAuthenticatedSession();

    startInactivityTimer();

    refreshProtectedViews();
}


// =====================================
// FIRST ADMIN SETUP
// =====================================

setupFormEl.addEventListener("submit", async function(event) {

    event.preventDefault();

    setupErrorEl.textContent = "";

    if (localStorage.getItem(AUTH_KEY)) {
        setupErrorEl.textContent =
            "Administrator account already exists.";

        showAuthMode("login");
        return;
    }

    const username = $("setupUsername").value.trim();
    const password = $("setupPassword").value;
    const confirmPassword = $("confirmPassword").value;

    if (username.length < 3) {
        setupErrorEl.textContent =
            "Username must contain at least 3 characters.";
        return;
    }

    if (password.length < 8) {
        setupErrorEl.textContent =
            "Password must contain at least 8 characters.";
        return;
    }

    if (password !== confirmPassword) {
        setupErrorEl.textContent =
            "Passwords do not match.";
        return;
    }

    try {

        const salt = authToBase64(
            crypto.getRandomValues(new Uint8Array(16))
        );

        const passwordHash = await hashAdminPassword(
            password,
            salt
        );

        localStorage.setItem(AUTH_KEY, JSON.stringify({
            username: username.toLowerCase(),
            salt: salt,
            passwordHash: passwordHash,
            createdAt: new Date().toISOString()
        }));

        alert("Administrator account created successfully!");

        setupFormEl.reset();

        showAuthMode("login");

    } catch (error) {
        setupErrorEl.textContent = error.message;
    }

});


// =====================================
// LOGIN VALIDATION
// =====================================

loginFormEl.addEventListener("submit", async function(event) {

    event.preventDefault();

    loginErrorEl.textContent = "";

    const username = $("loginUsername").value.trim().toLowerCase();
    const password = $("loginPassword").value;

    if (Date.now() < loginBlockedUntil) {

        const seconds = Math.ceil(
            (loginBlockedUntil - Date.now()) / 1000
        );

        loginErrorEl.textContent =
            "Too many attempts. Try again in " + seconds + " seconds.";

        return;
    }

    try {

        const savedData = localStorage.getItem(AUTH_KEY);

        if (!savedData) {
            showAuthMode("setup");
            return;
        }

        const admin = JSON.parse(savedData);

        const enteredHash = await hashAdminPassword(
            password,
            admin.salt
        );

        const validUsername = username === admin.username;

        const validPassword = comparePasswordHashes(
            enteredHash,
            admin.passwordHash
        );

        if (validUsername && validPassword) {

            unlockApplication();

            alert("Login successful. Welcome Seafarer!");

        } else {

            failedLoginAttempts++;

            if (failedLoginAttempts >= MAX_LOGIN_ATTEMPTS) {

                loginBlockedUntil = Date.now() + LOGIN_LOCKOUT_MS;
                failedLoginAttempts = 0;

                loginErrorEl.textContent =
                    "Too many failed attempts. Login locked for 30 seconds.";

            } else {

                loginErrorEl.textContent =
                    "Incorrect username or password. Attempt " +
                    failedLoginAttempts + " of " +
                    MAX_LOGIN_ATTEMPTS + ".";

            }

            $("loginPassword").value = "";

        }

    } catch (error) {
        loginErrorEl.textContent = "Login error: " + error.message;
    }

});


// =====================================
// PASSWORD VISIBILITY
// =====================================

passwordToggleEl.addEventListener("click", function() {

    const passwordInput = $("loginPassword");

    const showing = passwordInput.type === "text";

    passwordInput.type = showing ? "password" : "text";

    passwordToggleEl.textContent = showing ? "👁" : "🙈";

});

// =====================================
// LOGOUT BUTTON - HAMBURGER MENU
// =====================================

const logoutButton = document.createElement("button");

logoutButton.type = "button";
logoutButton.textContent = "🔒 LOGOUT";
logoutButton.className = "auth-logout";

logoutButton.style.cssText = `
    display: block;
    width: 85%;
    max-width: 260px;
    margin: auto auto 20px auto;
    padding: 12px 16px;
    border-radius: 10px;
    border: 1px solid #f5c66a;
    background: #102b45;
    color: white;
    font-weight: bold;
    text-align: center;
    cursor: pointer;
`;

logoutButton.addEventListener("click", function() {

    if (!confirm("Are you sure you want to logout?")) return;

    // Close hamburger menu
    dashboardMenu.classList.remove("menu-open");
    dashboardMenu.hidden = true;

    dashboardMenuToggle.setAttribute("aria-expanded", "false");

    document.body.classList.remove("dashboard-menu-active");

    // Return to login screen
    lockApplication();

});

// Place logout button inside hamburger menu
if (dashboardMenu) {
    dashboardMenu.appendChild(logoutButton);
}


// =====================================
// BACKGROUND / TAB HANDLING
// =====================================

document.addEventListener("visibilitychange", function() {

    if (document.hidden) {

        // Preserve session timestamp when app goes background
        clearTimeout(inactivityTimer);

        saveAuthenticatedSession();

    } else {

        if (isAuthenticated) {

            // Check elapsed time without resetting activity
            startInactivityTimer();

        } else {

            restoreAuthenticatedSession();

        }

    }

});


// Save session when Android pauses WebView
window.addEventListener("pagehide", function() {
    saveAuthenticatedSession();
});


// Restore or validate session when WebView resumes
window.addEventListener("pageshow", function() {

    if (isAuthenticated) {

        startInactivityTimer();

    } else {

        restoreAuthenticatedSession();

    }

});



// =====================================
// INITIALIZE AUTHENTICATION
// =====================================

if (!restoreAuthenticatedSession()) {
    lockApplication();
}

console.log("Maritime Secure Login initialized.");

// =====================================
// DASHBOARD HAMBURGER MENU
// =====================================

const dashboardMenuToggle =
    document.getElementById("dashboardMenuToggle");

const dashboardMenu =
    document.getElementById("dashboardMenu");

const dashboardMenuClose =
    document.getElementById("dashboardMenuClose");

if (dashboardMenuToggle && dashboardMenu && dashboardMenuClose) {
    
function openDashboardMenu() {
    dashboardMenu.hidden = false;

    // Prevent background dashboard scrolling
    document.body.classList.add("dashboard-menu-active");

    requestAnimationFrame(function() {
        requestAnimationFrame(function() {
            dashboardMenu.classList.add("menu-open");
        });
    });

    dashboardMenuToggle.setAttribute("aria-expanded", "true");
}

function closeDashboardMenu() {
    dashboardMenu.classList.remove("menu-open");

    dashboardMenuToggle.setAttribute("aria-expanded", "false");

    setTimeout(function() {
        if (!dashboardMenu.classList.contains("menu-open")) {
            dashboardMenu.hidden = true;

            // Restore dashboard scrolling
            document.body.classList.remove("dashboard-menu-active");
        }
    }, 450);
}



// =====================================
// DASHBOARD MENU PAGES
// =====================================

const menuContent = document.querySelector(
    "#dashboardMenu .dashboard-menu-content"
);

const navigationPanel = document.querySelector(
    "#dashboardSection .section-navigation"
);

const backupPanel = document.querySelector(
    "#dashboardSection .backup-panel"
);

const existingLogoutButton = document.querySelector(
    "#dashboardSection .auth-logout"
);

if (menuContent) {

    menuContent.innerHTML = `

        <!-- MAIN MENU -->
        <div id="menuHome">

            <button type="button" class="menu-page-button"
                id="openNavigationPage">
                 Navigation
                <span>❯</span>
            </button>

            <button type="button" class="menu-page-button"
                id="openBackupPage">
                Backup & Restore
                <span>❯</span>
            </button>

            <div id="menuLogoutContent"></div>

        </div>

        <!-- NAVIGATION PAGE -->
        <div id="menuNavigationPage" hidden>

            <button type="button" class="menu-back-button"
                id="backFromNavigation">
                ← Back to Menu
            </button>

            <h3>NAVIGATION</h3>

            <div id="menuNavigationContent"></div>

        </div>

        <!-- BACKUP PAGE -->
        <div id="menuBackupPage" hidden>

            <button type="button" class="menu-back-button"
                id="backFromBackup">
                ← Back to Menu
            </button>

            <h3>BACKUP & RESTORE</h3>

            <div id="menuBackupContent"></div>

        </div>
    `;

    

    // Move existing Navigation to independent page
const navigationHomeContent = document.getElementById(
    "navigationHomeContent"
);

if (navigationPanel && navigationHomeContent) {
    navigationHomeContent.appendChild(navigationPanel);
}

    // Move existing Backup panel to independent page

const backupHomeContent = document.getElementById(
    "backupHomeContent"
);

if (backupPanel && backupHomeContent) {
    backupHomeContent.appendChild(backupPanel);
}

    // Move existing Logout button
    if (existingLogoutButton) {
        document.getElementById("menuLogoutContent")
            .appendChild(existingLogoutButton);
    }

    const menuHome = document.getElementById("menuHome");
    const navigationPage =
        document.getElementById("menuNavigationPage");
    const backupPage =
        document.getElementById("menuBackupPage");

    // OPEN INDEPENDENT NAVIGATION PAGE

document.getElementById("openNavigationPage")
    .addEventListener("click", function() {

        const navigationHomePage =
            document.getElementById("navigationHomePage");

        // Close hamburger menu
        dashboardMenu.hidden = true;

        dashboardMenuToggle.setAttribute(
            "aria-expanded",
            "false"
        );

        // Hide other application sections
        document.querySelectorAll(".app-section").forEach(
            function(section) {
                section.hidden = true;
                section.classList.remove("active");
            }
        );

        // Show independent Navigation page
        navigationHomePage.hidden = false;
        navigationHomePage.classList.add("active");

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });

    });

    // OPEN INDEPENDENT BACKUP PAGE

document.getElementById("openBackupPage")
    .addEventListener("click", function() {

        const backupHomePage =
            document.getElementById("backupHomePage");

        // Close hamburger menu
        dashboardMenu.hidden = true;

        dashboardMenuToggle.setAttribute(
            "aria-expanded",
            "false"
        );

        // Hide all application sections
        document.querySelectorAll(".app-section").forEach(
            function(section) {
                section.hidden = true;
                section.classList.remove("active");
            }
        );

        // Show independent Backup page
        backupHomePage.hidden = false;
        backupHomePage.classList.add("active");

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });

    });

    // Back from Navigation
    document.getElementById("backFromNavigation")
        .addEventListener("click", function() {
            navigationPage.hidden = true;
            backupPage.hidden = true;
            menuHome.hidden = false;
        });

    // Back from Backup
    
    document.getElementById("backFromBackup")
        .addEventListener("click", function() {
            navigationPage.hidden = true;
            backupPage.hidden = true;
            menuHome.hidden = false;
        });

} // END if (menuContent)


// =====================================
// DASHBOARD MENU EVENT LISTENERS
// =====================================

dashboardMenuToggle.addEventListener("click", function() {

    if (dashboardMenu.hidden) {
        openDashboardMenu();
    } else {
        closeDashboardMenu();
    }

});

dashboardMenuClose.addEventListener(
    "click",
    closeDashboardMenu
);

document.addEventListener("keydown", function(event) {

    if (event.key === "Escape" && !dashboardMenu.hidden) {
        closeDashboardMenu();
    }

});

} // END if (dashboardMenuToggle && dashboardMenu && dashboardMenuClose)

// =====================================
// INDEPENDENT PAGE BACK BUTTONS
// =====================================

function returnToMainDashboard() {

    document.querySelectorAll(".app-section").forEach(
        function(section) {
            section.hidden = true;
            section.classList.remove("active");
        }
    );

    const dashboard = document.getElementById(
        "dashboardSection"
    );

    if (dashboard) {
        dashboard.hidden = false;
        dashboard.classList.add("active");
    }

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

const backToMainDashboard = document.getElementById(
    "backToMainDashboard"
);

const backFromBackupHome = document.getElementById(
    "backFromBackupHome"
);

if (backToMainDashboard) {
    backToMainDashboard.addEventListener(
        "click",
        returnToMainDashboard
    );
}

if (backFromBackupHome) {
    backFromBackupHome.addEventListener(
        "click",
        returnToMainDashboard
    );
}
