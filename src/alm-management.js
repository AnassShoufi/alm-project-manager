function loadSidebarCompanyLogo(){

    const logo =
        localStorage.getItem(
            "alm_company_logo"
        );

    const image =
        document.getElementById(
            "sidebarCompanyLogo"
        );

    if(!image){
        return;
    }

    if(logo){

        image.src = logo;

    }else{

        image.style.display = "none";

        const fallback =
            document.createElement("div");

        fallback.className = "logo-box";

        fallback.textContent = "ALM";

        image.parentNode.insertBefore(
            fallback,
            image
        );

    }

}

document.addEventListener(
    "DOMContentLoaded",
    function(){

        loadSidebarCompanyLogo();

    }
);
/* =====================================================
   TENDERS MODULE
   INDEPENDENT FROM PROJECTS
===================================================== */

let tenders = JSON.parse(
    localStorage.getItem("alm_tenders") || "[]"
);

let currentTenderId = null;
let currentTenderFolderId = null;


/* =========================
   TENDER INFORMATION DEFAULTS
========================= */

function ensureTenderInfo(tender){

    if(!tender) return;

    if(tender.reference === undefined){
        tender.reference = "";
    }

    if(tender.client === undefined){
        tender.client = "";
    }

    if(tender.submissionDeadline === undefined){
        tender.submissionDeadline = "";
    }

    if(!tender.status){
        tender.status = "New";
    }

    return tender;
}


/* =========================
   TENDERS STORAGE
========================= */

function persistTenders(){

    try{
        return almSafeStorageSet(
            "alm_tenders",
            JSON.stringify(tenders)
        );
    }catch(error){
        almReportStorageFailure("alm_tenders (serialization)", error);
        return false;
    }

}


/* =========================
   CREATE DEFAULT FOLDERS
========================= */

function createTenderFolders(){

    const fromClientId =
        "folder-" + Date.now() + "-client";

    const almId =
        "folder-" + Date.now() + "-alm";

    const commercialId =
        "folder-" + Date.now() + "-commercial";

    return [

        {
            id: fromClientId,
            name: "From Client",
            parentId: null,
            type: "client"
        },

        {
            id: almId,
            name: "ALM Submittal",
            parentId: null,
            type: "alm"
        },

        {
            id: commercialId,
            name: "Commercial",
            parentId: almId,
            type: "commercial"
        }

    ];

}


/* =========================
   SHOW TENDERS
========================= */

window.showTenders = function(){

    if(!almCanAccessTenders()){
        alert("Access denied. Tenders are restricted to Anass, Wael and Karim.");
        return;
    }

    tenders.forEach(function(tender){
        ensureTenderInfo(tender);
    });

    document
        .querySelectorAll(".menu button")
        .forEach(function(btn){
            btn.classList.remove("active");
        });

    const page =
        document.getElementById("pageContent");

    if(!page) return;

    page.innerHTML = `

        <div class="page-title">

            <div>

                <h1>📑 Tenders</h1>

                <p>
                    Tender Management
                </p>

            </div>

            <button
                class="btn btn-primary"
                onclick="addNewTender()"
            >
                + New Tender
            </button>

        </div>


        <div class="panel">

            <div class="panel-header">

                <h2>Active Tenders</h2>

            </div>


            ${
                tenders.length === 0

                ?

                `
                <div class="empty">

                    No tenders found.

                    <div style="
                        margin-top:15px;
                    ">

                        <button
                            class="btn btn-primary"
                            onclick="addNewTender()"
                        >
                            + Create First Tender
                        </button>

                    </div>

                </div>
                `

                :

                `

                <div class="table-wrap">

                    <table>

                        <thead>

                            <tr>

                                <th>S/N</th>

                                <th>Tender / Project</th>

                                <th>Reference</th>

                                <th>Client</th>

                                <th>Submission Deadline</th>

                                <th>Status</th>

                                <th>Documents</th>

                                <th>Actions</th>

                            </tr>

                        </thead>


                        <tbody>

                            ${
                                tenders.map(function(tender,index){

                                    return `

                                    <tr>

                                        <td>
                                            ${index + 1}
                                        </td>


                                        <td>

                                            <strong>
                                                ${escapeHTML(
                                                    tender.name
                                                )}
                                            </strong>

                                        </td>


                                        <td>
                                            ${escapeHTML(
                                                tender.reference || "-"
                                            )}
                                        </td>


                                        <td>
                                            ${escapeHTML(
                                                tender.client || "-"
                                            )}
                                        </td>


                                        <td>
                                            ${escapeHTML(
                                                tender.submissionDeadline || "-"
                                            )}
                                        </td>


                                        <td>
                                            <span style="
                                                display:inline-block;
                                                padding:4px 9px;
                                                border-radius:6px;
                                                background:#f1f5f9;
                                                font-weight:700;
                                            ">
                                                ${escapeHTML(
                                                    tender.status || "New"
                                                )}
                                            </span>
                                        </td>


                                        <td>
                                            ${
                                                Array.isArray(
                                                    tender.documents
                                                )
                                                ?
                                                tender.documents.length
                                                :
                                                0
                                            }
                                        </td>


                                        <td>

                                        <div class="actions">

    <button
        class="action-btn"
        onclick="
            openTender(
                '${tender.id}'
            );
        "
    >
        Open
    </button>


    <button
        class="action-btn"
        onclick="
            editTenderInfo(
                '${tender.id}'
            );
        "
    >
        Edit
    </button>


    <button
        class="action-btn"
        onclick="
            renameTender(
                '${tender.id}'
            );
        "
    >
        Rename
    </button>


    <button
        class="action-btn"
        onclick="
            deleteTender(
                '${tender.id}'
            );
        "
    >
        Delete
    </button>

</div>

                                        </td>

                                    </tr>

                                    `;

                                }).join("")
                            }

                        </tbody>

                    </table>

                </div>

                `

            }

        </div>

    `;

};


/* =========================
   ADD NEW TENDER
========================= */

window.addNewTender = function(){

    const name = prompt(
        "Enter Tender / Project Name:"
    );

    if(!name || !name.trim()){

        return;

    }


    const referenceInput = prompt(
        "Tender Reference (optional):",
        ""
    );

    if(referenceInput === null){
        return;
    }


    const clientInput = prompt(
        "Client (optional):",
        ""
    );

    if(clientInput === null){
        return;
    }


    const deadlineInput = prompt(
        "Submission Deadline (YYYY-MM-DD, optional):",
        ""
    );

    if(deadlineInput === null){
        return;
    }


    const statusInput = prompt(
        "Tender Status:\nNew / Under Preparation / Submitted / Under Review / Won / Lost",
        "New"
    );

    if(statusInput === null){
        return;
    }


    const allowedStatuses = [
        "New",
        "Under Preparation",
        "Submitted",
        "Under Review",
        "Won",
        "Lost"
    ];

    const selectedStatus =
        allowedStatuses.indexOf(statusInput.trim()) !== -1
        ? statusInput.trim()
        : "New";


    const folders =
        createTenderFolders();


    const tender = {

        id:
            "tender-" +
            Date.now(),

        name:
            name.trim(),

        reference:
            referenceInput.trim(),

        client:
            clientInput.trim(),

        submissionDeadline:
            deadlineInput.trim(),

        status:
            selectedStatus,

        createdDate:
            new Date().toISOString().split("T")[0],

        folders:
            folders,

        documents: [],

        technicalSubmissionLink:
            "",

        clientDriveLink:
            ""

    };


    tenders.push(tender);

    persistTenders();

    openTender(tender.id);

};


/* =========================
   OPEN TENDER
========================= */

window.openTender = function(tenderId){

    if(!almCanAccessTenders()){
        alert("Access denied. Tenders are restricted to Anass, Wael and Karim.");
        return;
    }

    const tender =
        tenders.find(function(t){

            return String(t.id) ===
                   String(tenderId);

        });


    if(!tender) return;

    ensureTenderInfo(tender);


    currentTenderId =
        tender.id;


    currentTenderFolderId =
        null;


    renderTender(tender);

};


/* =========================
   RENDER TENDER
========================= */

function renderTender(tender){

    ensureTenderInfo(tender);

    const page =
        document.getElementById(
            "pageContent"
        );

    if(!page) return;


    const fromClient =
        tender.folders.find(function(folder){

            return folder.type === "client";

        });


    const almSubmittal =
        tender.folders.find(function(folder){

            return folder.type === "alm";

        });


    const commercial =
        tender.folders.find(function(folder){

            return folder.type === "commercial";

        });


    page.innerHTML = `

        <div class="page-title">

            <div>

                <h1>
                    📑 ${escapeHTML(tender.name)}
                </h1>

                <p>
                    Tender Management
                </p>

            </div>


            <button
                class="btn btn-secondary"
                onclick="showTenders()"
            >
                ← Back to Tenders
            </button>

        </div>


        <div class="panel">

            <div class="panel-header">

                <div>
                    <h2>Tender Information</h2>
                    <p>Basic tender details</p>
                </div>

                <button
                    class="btn btn-secondary"
                    onclick="editTenderInfo('${tender.id}')"
                >
                    Edit Information
                </button>

            </div>


            <div style="
                padding:20px;
                display:grid;
                grid-template-columns:repeat(4,minmax(160px,1fr));
                gap:16px;
            ">

                <div>
                    <div style="font-size:11px;color:#64748b;margin-bottom:5px;">Tender Reference</div>
                    <strong>${escapeHTML(tender.reference || "-")}</strong>
                </div>

                <div>
                    <div style="font-size:11px;color:#64748b;margin-bottom:5px;">Client</div>
                    <strong>${escapeHTML(tender.client || "-")}</strong>
                </div>

                <div>
                    <div style="font-size:11px;color:#64748b;margin-bottom:5px;">Submission Deadline</div>
                    <strong>${escapeHTML(tender.submissionDeadline || "-")}</strong>
                </div>

                <div>
                    <div style="font-size:11px;color:#64748b;margin-bottom:5px;">Status</div>
                    <span style="
                        display:inline-block;
                        padding:5px 10px;
                        border-radius:6px;
                        background:#f1f5f9;
                        font-weight:700;
                    ">
                        ${escapeHTML(tender.status || "New")}
                    </span>
                </div>

            </div>

        </div>


        <div class="panel" style="margin-top:20px">

            <div class="panel-header">

                <h2>From Client</h2>

            </div>


            <div style="padding:20px">

                <div style="
                    display:flex;
                    gap:10px;
                    align-items:center;
                    flex-wrap:wrap;
                ">

                    <input
                        id="tenderClientDrive"
                        type="url"
                        value="${escapeHTML(
                            tender.clientDriveLink || ""
                        )}"
                        placeholder="https://drive.google.com/..."
                        style="
                            flex:1;
                            min-width:300px;
                        "
                    >


                    <button
                        class="btn btn-primary"
                        onclick="
                            saveTenderClientDrive(
                                '${tender.id}'
                            );
                        "
                    >
                        Save Google Drive Link
                    </button>


                    ${
                        tender.clientDriveLink

                        ?

                        `
                        <a
                            href="${escapeHTML(
                                tender.clientDriveLink
                            )}"
                            target="_blank"
                            class="btn btn-secondary"
                        >
                            Open Drive
                        </a>
                        `

                        :

                        ""

                    }

                </div>

            </div>

        </div>


        <div class="panel" style="margin-top:20px">

            <div class="panel-header">

                <h2>ALM Submittal</h2>

            </div>


            <div style="
                padding:20px;
            ">


                <!-- COMMERCIAL -->

                <div class="tender-folder-card">

                    <div class="tender-folder-icon">
                        📁
                    </div>

                    <div style="flex:1">

                        <strong>
                            Commercial
                        </strong>

                        <div style="
                            font-size:12px;
                            color:#64748b;
                            margin-top:4px;
                        ">
                            Commercial documents and revisions
                        </div>

                    </div>


                    <button
                        class="btn btn-primary"
                        onclick="
                            openTenderFolder(
                                '${tender.id}',
                                '${commercial.id}'
                            );
                        "
                    >
                        Open
                    </button>

                </div>


                <!-- TECHNICAL -->

                <div class="tender-folder-card">

                    <div class="tender-folder-icon">
                        📐
                    </div>

                    <div style="flex:1">

                        <strong>
                            Technical Submission
                        </strong>

                        <div style="
                            font-size:12px;
                            color:#64748b;
                            margin-top:4px;
                        ">
                            Google Drive Submission Folder
                        </div>

                    </div>


                    <input
                        id="tenderTechnicalDrive"
                        type="url"
                        value="${escapeHTML(
                            tender.technicalSubmissionLink || ""
                        )}"
                        placeholder="Google Drive link"
                        style="
                            min-width:300px;
                        "
                    >


                    <button
                        class="btn btn-primary"
                        onclick="
                            saveTenderTechnicalDrive(
                                '${tender.id}'
                            );
                        "
                    >
                        Save
                    </button>


                    ${
                        tender.technicalSubmissionLink

                        ?

                        `
                        <a
                            href="${escapeHTML(
                                tender.technicalSubmissionLink
                            )}"
                            target="_blank"
                            class="btn btn-secondary"
                        >
                            Open
                        </a>
                        `

                        :

                        ""

                    }

                </div>


            </div>

        </div>


        <div
            id="tenderFolderArea"
            style="margin-top:20px"
        ></div>

    `;

}


/* =========================
   OPEN FOLDER
========================= */

window.openTenderFolder = function(
    tenderId,
    folderId
){

    const tender =
        tenders.find(function(t){

            return String(t.id) ===
                   String(tenderId);

        });


    if(!tender) return;


    const folder =
        tender.folders.find(function(f){

            return String(f.id) ===
                   String(folderId);

        });


    if(!folder) return;


    currentTenderId =
        tenderId;

    currentTenderFolderId =
        folderId;


    renderTenderFolder(
        tender,
        folder
    );

};


/* =========================
   RENDER COMMERCIAL TABLE
========================= */

function renderTenderFolder(
    tender,
    folder
){

    const area =
        document.getElementById(
            "tenderFolderArea"
        );


    if(!area) return;


    const documents =
        tender.documents.filter(function(doc){

            return String(doc.folderId) ===
                   String(folder.id);

        });


    area.innerHTML = `

        <div class="panel">

            <div class="panel-header">

                <div>

                    <h2>
                        📁 ${escapeHTML(folder.name)}
                    </h2>

                    <p>
                        ${documents.length}
                        document(s)
                    </p>

                </div>


                <button
                    class="btn btn-primary"
                    onclick="
                        addTenderDocument(
                            '${tender.id}',
                            '${folder.id}'
                        );
                    "
                >
                    + Add Document
                </button>

            </div>


            <div style="padding:0">

                ${
                    documents.length === 0

                    ?

                    `
                    <div class="empty">
                        No documents uploaded yet.
                    </div>
                    `

                    :

                    `

                    <div style="
                        overflow-x:auto;
                    ">

                        <table>

                            <thead>

                                <tr>

                                    <th>S/N</th>

                                    <th>
                                        Document Name
                                    </th>

                                    <th>
                                        Revision
                                    </th>

                                    <th>
                                        Date
                                    </th>

                                    <th>
                                        Uploaded By
                                    </th>

                                    <th>
                                        Status
                                    </th>

                                    <th>
                                        Actions
                                    </th>

                                </tr>

                            </thead>


                            <tbody>

                                ${
                                    documents.map(
                                        function(
                                            doc,
                                            index
                                        ){

                                            return `

                                            <tr>

                                                <td>
                                                    ${index + 1}
                                                </td>


                                                <td>

                                                    <strong>
                                                        ${escapeHTML(
                                                            doc.name
                                                        )}
                                                    </strong>

                                                    <div style="
                                                        font-size:11px;
                                                        color:#64748b;
                                                        margin-top:3px;
                                                    ">
                                                        ${escapeHTML(
                                                            doc.fileName || ""
                                                        )}
                                                    </div>

                                                </td>


                                                <td>

                                                    <span style="
                                                        display:inline-block;
                                                        padding:4px 9px;
                                                        border-radius:6px;
                                                        background:#eff6ff;
                                                        color:#1d4ed8;
                                                        font-weight:700;
                                                    ">
                                                        Rev ${doc.revision}
                                                    </span>

                                                </td>


                                                <td>
                                                    ${escapeHTML(
                                                        doc.date || "-"
                                                    )}
                                                </td>


                                                <td>
                                                    ${escapeHTML(
                                                        doc.uploadedBy || "-"
                                                    )}
                                                </td>


                                                <td>

                                                    <select
                                                        onchange="
                                                            updateTenderDocumentStatus(
                                                                '${tender.id}',
                                                                '${doc.id}',
                                                                this.value
                                                            );
                                                        "
                                                    >

                                                        <option
                                                            value="Submitted"
                                                            ${doc.status === "Submitted" ? "selected" : ""}
                                                        >
                                                            Submitted
                                                        </option>

                                                        <option
                                                            value="Under Review"
                                                            ${doc.status === "Under Review" ? "selected" : ""}
                                                        >
                                                            Under Review
                                                        </option>

                                                    </select>

                                                </td>


                                                <td>

                                                    <div class="actions">

                                                        <button
                                                            class="action-btn"
                                                            onclick="
                                                                viewTenderDocument(
                                                                    '${tender.id}',
                                                                    '${doc.id}'
                                                                );
                                                            "
                                                        >
                                                            View
                                                        </button>


                                                        <button
                                                            class="action-btn"
                                                            onclick="
                                                                downloadTenderDocument(
                                                                    '${tender.id}',
                                                                    '${doc.id}'
                                                                );
                                                            "
                                                        >
                                                            Download
                                                        </button>


                                                        <button
                                                            class="action-btn"
                                                            onclick="
                                                                deleteTenderDocument(
                                                                    '${tender.id}',
                                                                    '${doc.id}'
                                                                );
                                                            "
                                                        >
                                                            Delete
                                                        </button>

                                                    </div>

                                                </td>

                                            </tr>

                                            `;

                                        }
                                    ).join("")
                                }

                            </tbody>

                        </table>

                    </div>

                    `

                }

            </div>

        </div>

    `;

}


/* =========================
   NEXT REVISION
========================= */
function getNextTenderRevision(
    tender,
    folderId,
    documentName
){

    const normalizedName =
        documentName
            .trim()
            .toLowerCase();


    const revisions =
        tender.documents

            .filter(function(doc){

                return String(doc.folderId) ===
                       String(folderId) &&

                       String(doc.name || "")
                           .trim()
                           .toLowerCase() ===
                       normalizedName;

            })

            .map(function(doc){

                return Number(doc.revision);

            })

            .filter(function(value){

                return Number.isFinite(value);

            });


    if(revisions.length === 0){

        return 0;

    }


    return Math.max.apply(
        null,
        revisions
    ) + 1;

}

/* =====================================================
   TENDERS FILE DATABASE
===================================================== */

let tenderFileDBPromise = null;

function getTenderFileDB(){

    if(tenderFileDBPromise){
        return tenderFileDBPromise;
    }

    tenderFileDBPromise = new Promise(function(resolve,reject){

        if(!window.indexedDB){

            reject(
                new Error(
                    "IndexedDB is not available in this browser."
                )
            );

            return;
        }

        const request = indexedDB.open(
            "ALM_Tenders_Files",
            1
        );

        request.onupgradeneeded = function(){

            const db = request.result;

            if(
                !db.objectStoreNames.contains("files")
            ){

                db.createObjectStore(
                    "files"
                );

            }

        };

        request.onsuccess = function(){

            resolve(
                request.result
            );

        };

        request.onerror = function(){

            reject(
                request.error
            );

        };

    });

    return tenderFileDBPromise;

}


/* =====================================================
   SAVE TENDER FILE
===================================================== */

async function saveTenderFile(
    fileId,
    file
){

    const db =
        await getTenderFileDB();

    return new Promise(function(resolve,reject){

        const transaction =
            db.transaction(
                "files",
                "readwrite"
            );

        const store =
            transaction.objectStore(
                "files"
            );

        const request =
            store.put(
                file,
                fileId
            );

        request.onsuccess =
            function(){

                resolve();

            };

        request.onerror =
            function(){

                reject(
                    request.error
                );

            };

    });

}


/* =====================================================
   GET TENDER FILE
===================================================== */

async function getTenderFile(fileId){

    const db =
        await getTenderFileDB();

    return new Promise(function(resolve,reject){

        const transaction =
            db.transaction(
                "files",
                "readonly"
            );

        const store =
            transaction.objectStore(
                "files"
            );

        const request =
            store.get(
                fileId
            );

        request.onsuccess =
            function(){

                resolve(
                    request.result || null
                );

            };

        request.onerror =
            function(){

                reject(
                    request.error
                );

            };

    });

}


/* =====================================================
   DELETE TENDER FILE
===================================================== */

async function deleteTenderFile(fileId){

    if(!fileId){
        return;
    }

    const db =
        await getTenderFileDB();

    return new Promise(function(resolve,reject){

        const transaction =
            db.transaction(
                "files",
                "readwrite"
            );

        const store =
            transaction.objectStore(
                "files"
            );

        const request =
            store.delete(
                fileId
            );

        request.onsuccess =
            function(){

                resolve();

            };

        request.onerror =
            function(){

                reject(
                    request.error
                );

            };

    });

}
/* =====================================================
   ADD TENDER DOCUMENT
===================================================== */

window.addTenderDocument = function(
    tenderId,
    folderId
){

    const tender =
        tenders.find(function(t){

            return String(t.id) ===
                   String(tenderId);

        });


    if(!tender){
        return;
    }


    const input =
        document.createElement("input");

    input.type = "file";


    input.onchange = async function(){

        const file =
            input.files &&
            input.files[0];


        if(!file){
            return;
        }


        const defaultName =
            file.name.replace(
                /\.[^/.]+$/,
                ""
            );


        const documentName =
            prompt(
                "Document Name:",
                defaultName
            );


        if(
            !documentName ||
            !documentName.trim()
        ){

            return;

        }


        const suggestedRevision =
            getNextTenderRevision(
                tender,
                folderId,
                documentName
            );


        const revisionInput =
            prompt(
                "Revision:",
                String(
                    suggestedRevision
                )
            );


        if(
            revisionInput === null
        ){

            return;

        }


        const revision =
            Number(
                revisionInput
            );


        if(
            !Number.isInteger(revision) ||
            revision < 0
        ){

            alert(
                "Revision must be a whole number starting from 0."
            );

            return;

        }


        const uploadedBy =
            prompt(
                "Uploaded By:",
                "Project Manager"
            );


        if(
            uploadedBy === null
        ){

            return;

        }


        /* ---------------------------------------------
           UNIQUE FILE ID
        --------------------------------------------- */

        const fileId =
            "tender-file-" +
            Date.now() +
            "-" +
            Math.random()
                .toString(36)
                .substring(2);


        /* ---------------------------------------------
           DOCUMENT METADATA
        --------------------------------------------- */

        const documentRecord = {

            id:
                "doc-" +
                Date.now() +
                "-" +
                Math.random()
                    .toString(36)
                    .substring(2),

            folderId:
                folderId,

            name:
                documentName.trim(),

            revision:
                revision,

            date:
                new Date()
                    .toISOString()
                    .split("T")[0],

            uploadedBy:
                uploadedBy.trim(),

            status:
                "Submitted",

            fileName:
                file.name,

            fileType:
                file.type || "",

            fileSize:
                file.size,

            fileId:
                fileId

        };


        try{

            /* -----------------------------------------
               SAVE ACTUAL FILE TO INDEXED DB
            ----------------------------------------- */

            await saveTenderFile(
                fileId,
                file
            );


            /* -----------------------------------------
               SAVE ONLY METADATA TO LOCAL STORAGE
            ----------------------------------------- */

            tender.documents.push(
                documentRecord
            );


            persistTenders();


            /* -----------------------------------------
               REFRESH COMMERCIAL TABLE
            ----------------------------------------- */

            const folder =
                tender.folders.find(
                    function(f){

                        return String(f.id) ===
                               String(folderId);

                    }
                );


            if(folder){

                renderTenderFolder(
                    tender,
                    folder
                );

            }


            alert(
                "Document saved successfully."
            );


        }
        catch(error){

            console.error(
                "Tender document save error:",
                error
            );


            alert(
                "The document could not be saved.\n\n" +
                error.message
            );

        }

    };


    input.click();

};

/* =========================
   UPDATE STATUS
========================= */

window.updateTenderDocumentStatus = function(
    tenderId,
    documentId,
    status
){

    const tender =
        tenders.find(function(t){

            return String(t.id) ===
                   String(tenderId);

        });


    if(!tender) return;


    const documentRecord =
        tender.documents.find(function(doc){

            return String(doc.id) ===
                   String(documentId);

        });


    if(!documentRecord) return;


    documentRecord.status =
        status;


    persistTenders();

};


/* =====================================================
   VIEW TENDER DOCUMENT
===================================================== */

window.viewTenderDocument = async function(
    tenderId,
    documentId
){

    const tender =
        tenders.find(function(t){

            return String(t.id) ===
                   String(tenderId);

        });


    if(!tender){
        return;
    }


    const doc =
        tender.documents.find(function(d){

            return String(d.id) ===
                   String(documentId);

        });


    if(!doc){
        return;
    }


    try{

        const file =
            await getTenderFile(
                doc.fileId
            );


        if(!file){

            alert(
                "The document file was not found."
            );

            return;

        }


        const url =
            URL.createObjectURL(file);


        window.open(
            url,
            "_blank"
        );


        setTimeout(function(){

            URL.revokeObjectURL(url);

        },60000);


    }
    catch(error){

        console.error(
            "Tender document view error:",
            error
        );

        alert(
            "Unable to open the document."
        );

    }

};
/* =====================================================
   DOWNLOAD TENDER DOCUMENT
===================================================== */

window.downloadTenderDocument = async function(
    tenderId,
    documentId
){

    const tender =
        tenders.find(function(t){

            return String(t.id) ===
                   String(tenderId);

        });


    if(!tender){
        return;
    }


    const doc =
        tender.documents.find(function(d){

            return String(d.id) ===
                   String(documentId);

        });


    if(!doc){
        return;
    }


    try{

        const file =
            await getTenderFile(
                doc.fileId
            );


        if(!file){

            alert(
                "The document file was not found."
            );

            return;

        }


        const url =
            URL.createObjectURL(file);


        const link =
            document.createElement("a");


        link.href =
            url;

        link.download =
            doc.fileName ||
            doc.name ||
            "document";


        document.body.appendChild(
            link
        );


        link.click();


        link.remove();


        setTimeout(function(){

            URL.revokeObjectURL(url);

        },1000);


    }
    catch(error){

        console.error(
            "Tender document download error:",
            error
        );

        alert(
            "The document could not be downloaded."
        );

    }

};
/* =====================================================
   DELETE TENDER DOCUMENT
===================================================== */

window.deleteTenderDocument = async function(tenderId, documentId){
    const tender = tenders.find(t => String(t.id) === String(tenderId));
    if(!tender) return;

    const doc = (tender.documents || []).find(d => String(d.id) === String(documentId));
    if(!doc) return;

    if(!confirm("Delete this document and its local attachment?")) return;

    const oldDocuments = tender.documents || [];
    tender.documents = oldDocuments.filter(item => String(item.id) !== String(documentId));
    try{
        persistTenders();
    }catch(error){
        tender.documents = oldDocuments;
        console.error("Tender document deletion could not be saved:", error);
        alert("The document could not be deleted because the tender data could not be saved. The attachment was kept.\n\n" + (error.message || error));
        return;
    }

    const folder = (tender.folders || []).find(f => String(f.id) === String(currentTenderFolderId));
    if(folder) renderTenderFolder(tender, folder);
    else showTenders();

    if(doc.fileId){
        const stillReferenced = tenders.some(other =>
            (other.documents || []).some(item => item && String(item.fileId) === String(doc.fileId))
        );
        if(!stillReferenced){
            try{ await deleteTenderFile(doc.fileId); }
            catch(error){
                console.error("Tender document attachment cleanup failed:", doc.fileId, error);
                alert("The document record was deleted, but its attachment could not be removed from local storage. Review the console for details.");
            }
        }
    }
};
/* =========================
   EDIT TENDER INFORMATION
========================= */

window.editTenderInfo = function(tenderId){

    const tender =
        tenders.find(function(t){

            return String(t.id) ===
                   String(tenderId);

        });


    if(!tender) return;


    ensureTenderInfo(tender);


    const modal =
        document.createElement("div");


    modal.id =
        "editTenderModal";


    modal.className =
        "modal-overlay";


    modal.style.display =
        "flex";


    modal.innerHTML = `

        <div
            class="modal"
            style="
                max-width:800px;
                width:95%;
            "
        >

            <div class="modal-header">

                <h2>
                    ✏️ Edit Tender
                </h2>

                <button
                    class="close"
                    type="button"
                    onclick="
                        closeEditTenderModal()
                    "
                >
                    ×
                </button>

            </div>


            <form
                onsubmit="
                    saveEditedTender(
                        event,
                        '${tender.id}'
                    )
                "
            >

                <div class="modal-body">

                    <div class="form-grid">


                        <!-- TENDER / PROJECT NAME -->

                        <div class="form-group full">

                            <label>
                                Tender / Project Name *
                            </label>

                            <input
                                id="editTenderName"
                                type="text"
                                required
                                value="${escapeHTML(
                                    tender.name || ""
                                )}"
                            >

                        </div>


                        <!-- REFERENCE -->

                        <div class="form-group">

                            <label>
                                Tender Reference
                            </label>

                            <input
                                id="editTenderReference"
                                type="text"
                                value="${escapeHTML(
                                    tender.reference || ""
                                )}"
                            >

                        </div>


                        <!-- CLIENT -->

                        <div class="form-group">

                            <label>
                                Client
                            </label>

                            <input
                                id="editTenderClient"
                                type="text"
                                value="${escapeHTML(
                                    tender.client || ""
                                )}"
                            >

                        </div>


                        <!-- SUBMISSION DEADLINE -->

                        <div class="form-group">

                            <label>
                                Submission Deadline
                            </label>

                            <input
                                id="editTenderDeadline"
                                type="date"
                                value="${escapeHTML(
                                    tender.submissionDeadline || ""
                                )}"
                            >

                        </div>


                        <!-- STATUS -->

                        <div class="form-group">

                            <label>
                                Status
                            </label>

                            <select
                                id="editTenderStatus"
                            >

                                <option
                                    value="New"
                                    ${
                                        tender.status === "New"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    New
                                </option>

                                <option
                                    value="Under Preparation"
                                    ${
                                        tender.status ===
                                        "Under Preparation"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    Under Preparation
                                </option>

                                <option
                                    value="Submitted"
                                    ${
                                        tender.status === "Submitted"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    Submitted
                                </option>

                                <option
                                    value="Under Review"
                                    ${
                                        tender.status ===
                                        "Under Review"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    Under Review
                                </option>

                                <option
                                    value="Won"
                                    ${
                                        tender.status === "Won"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    Won
                                </option>

                                <option
                                    value="Lost"
                                    ${
                                        tender.status === "Lost"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    Lost
                                </option>

                            </select>

                        </div>


                    </div>

                </div>


                <div class="modal-footer">

                    <button
                        type="button"
                        class="btn btn-secondary"
                        onclick="
                            closeEditTenderModal()
                        "
                    >
                        Cancel
                    </button>


                    <button
                        type="submit"
                        class="btn btn-primary"
                    >
                        Save Changes
                    </button>

                </div>

            </form>

        </div>

    `;


    document.body.appendChild(modal);


    modal.addEventListener(
        "click",
        function(event){

            if(event.target === modal){

                closeEditTenderModal();

            }

        }
    );

};


/* =========================
   CLOSE EDIT TENDER MODAL
========================= */

window.closeEditTenderModal = function(){

    const modal =
        document.getElementById(
            "editTenderModal"
        );


    if(modal){

        modal.remove();

    }

};


/* =========================
   SAVE EDITED TENDER
========================= */

window.saveEditedTender = function(
    event,
    tenderId
){

    event.preventDefault();


    const tender =
        tenders.find(function(t){

            return String(t.id) ===
                   String(tenderId);

        });


    if(!tender) return;


    const name =
        document
            .getElementById(
                "editTenderName"
            )
            .value
            .trim();


    const reference =
        document
            .getElementById(
                "editTenderReference"
            )
            .value
            .trim();


    const client =
        document
            .getElementById(
                "editTenderClient"
            )
            .value
            .trim();


    const deadline =
        document
            .getElementById(
                "editTenderDeadline"
            )
            .value;


    const status =
        document
            .getElementById(
                "editTenderStatus"
            )
            .value;


    if(!name){

        alert(
            "Tender / Project Name is required."
        );

        return;

    }


    tender.name =
        name;

    tender.reference =
        reference;

    tender.client =
        client;

    tender.submissionDeadline =
        deadline;

    tender.status =
        status;


    persistTenders();


    closeEditTenderModal();


    showTenders();

};
/* =========================
   RENAME TENDER
========================= */

window.renameTender = function(tenderId){

    const tender =
        tenders.find(function(t){

            return String(t.id) ===
                   String(tenderId);

        });


    if(!tender) return;


    const newName =
        prompt(
            "Tender / Project Name:",
            tender.name
        );


    if(
        !newName ||
        !newName.trim()
    ){

        return;

    }


    tender.name =
        newName.trim();


    persistTenders();


    showTenders();

};


/* =========================
   DELETE TENDER
========================= */

window.deleteTender = async function(tenderId){

    const tender = tenders.find(function(t){
        return String(t.id) === String(tenderId);
    });
    if(!tender) return;

    const confirmed = confirm(
        `Delete tender "${tender.name}" and its locally stored attachments?`
    );
    if(!confirmed) return;

    const previousTenders = tenders;
    const fileIds = (tender.documents || [])
        .map(doc => doc && doc.fileId)
        .filter(Boolean);

    tenders = tenders.filter(function(t){
        return String(t.id) !== String(tenderId);
    });

    try{
        persistTenders();
    }catch(error){
        tenders = previousTenders;
        console.error("Tender deletion could not be saved:", error);
        alert("The tender could not be deleted because the tender list could not be saved. No attachments were removed.\n\n" + (error.message || error));
        return;
    }

    showTenders();

    let cleanupFailures = 0;
    for(const fileId of fileIds){
        const stillReferenced = tenders.some(other =>
            (other.documents || []).some(doc => doc && String(doc.fileId) === String(fileId))
        );
        if(stillReferenced) continue;

        try{
            await deleteTenderFile(fileId);
        }catch(error){
            cleanupFailures++;
            console.error("Tender attachment cleanup failed:", fileId, error);
        }
    }

    if(cleanupFailures){
        alert(`The tender was deleted, but ${cleanupFailures} attachment(s) could not be removed from local storage. Review the console for cleanup errors.`);
    }
};


/* =========================
   SAVE CLIENT DRIVE
========================= */

window.saveTenderClientDrive = function(
    tenderId
){

    const tender =
        tenders.find(function(t){

            return String(t.id) ===
                   String(tenderId);

        });


    if(!tender) return;


    const input =
        document.getElementById(
            "tenderClientDrive"
        );


    tender.clientDriveLink =
        input
        ?
        input.value.trim()
        :
        "";


    persistTenders();

    renderTender(tender);

};


/* =========================
   SAVE TECHNICAL DRIVE
========================= */

window.saveTenderTechnicalDrive = function(
    tenderId
){

    const tender =
        tenders.find(function(t){

            return String(t.id) ===
                   String(tenderId);

        });


    if(!tender) return;


    const input =
        document.getElementById(
            "tenderTechnicalDrive"
        );


    tender.technicalSubmissionLink =
        input
        ?
        input.value.trim()
        :
        "";


    persistTenders();

    renderTender(tender);

};

  /* =====================================================
   MANAGEMENT TASKS MODULE
   INDEPENDENT FROM PROJECTS
   MANAGEMENT TASKS + MEETINGS / SCHEDULE
===================================================== */

const MANAGEMENT_USERS = [
    "Wael Mansour (MD)",
    "Karim Mansour (OM)",
    "Anass Shoufi (GM)",
    "Shadi Diab (Admin)"
];

let managementTasks = JSON.parse(localStorage.getItem("alm_management_tasks") || "[]");
let managementMeetings = JSON.parse(localStorage.getItem("alm_management_meetings") || "[]");
        
let managementInstructions = JSON.parse(
    localStorage.getItem("alm_management_instructions") || "[]"
);

let currentManagementTab = "tasks";

function persistManagement(){
    try{
        const values = [
            ["alm_management_tasks", JSON.stringify(managementTasks)],
            ["alm_management_meetings", JSON.stringify(managementMeetings)],
            ["alm_management_instructions", JSON.stringify(managementInstructions)]
        ];
        for(const entry of values){
            if(!almSafeStorageSet(entry[0], entry[1])) return false;
        }
        return true;
    }catch(error){
        almReportStorageFailure("management data (serialization)", error);
        return false;
    }
}

/* =====================================================
   MEETING REMINDERS / RED IN-ERP NOTIFICATIONS
   24 HOURS + 2 HOURS BEFORE MEETING
===================================================== */

const MANAGEMENT_NOTIFICATION_USER_KEY = "alm_management_notification_user";
const MANAGEMENT_REMINDER_WINDOW_MS = 30 * 60 * 1000;

function getManagementNotificationUser(){
    return localStorage.getItem(MANAGEMENT_NOTIFICATION_USER_KEY) || MANAGEMENT_USERS[0];
}

window.setManagementNotificationUser = function(user){
    if(!MANAGEMENT_USERS.includes(user)) return;
    localStorage.setItem(MANAGEMENT_NOTIFICATION_USER_KEY, user);
    renderManagementModule();
};

function managementMeetingTimestamp(meeting){
    if(!meeting || !meeting.date) return null;

    const parts = String(meeting.date).split("-").map(Number);
    if(parts.length !== 3 || parts.some(Number.isNaN)) return null;

    const timeParts = String(meeting.time || "00:00").split(":").map(Number);
    const hour = Number.isFinite(timeParts[0]) ? timeParts[0] : 0;
    const minute = Number.isFinite(timeParts[1]) ? timeParts[1] : 0;

    const dt = new Date(parts[0], parts[1] - 1, parts[2], hour, minute, 0, 0);
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
}

function managementMeetingReminder(meeting){
    if(!meeting || meeting.status !== "Scheduled") return "";

    const currentUser = getManagementNotificationUser();
    const attendees = Array.isArray(meeting.attendees) ? meeting.attendees : [];

    if(meeting.organizer !== currentUser && !attendees.includes(currentUser)){
        return "";
    }

    const meetingTime = managementMeetingTimestamp(meeting);
    if(!meetingTime) return "";

    const remaining = meetingTime - Date.now();
    if(remaining <= 0) return "";

    const twentyFourHours = 24 * 60 * 60 * 1000;
    const twoHours = 2 * 60 * 60 * 1000;

    if(remaining <= twentyFourHours && remaining > twentyFourHours - MANAGEMENT_REMINDER_WINDOW_MS){
        return `🔴 Meeting Reminder: This meeting is tomorrow at ${meeting.time || "-"}`;
    }

    if(remaining <= twoHours && remaining > twoHours - MANAGEMENT_REMINDER_WINDOW_MS){
        return `🔴 Meeting Reminder: This meeting starts in 2 hours at ${meeting.time || "-"}`;
    }

    return "";
}

function managementMeetingReminderClass(meeting){
    return managementMeetingReminder(meeting) ? "management-meeting-reminder-active" : "";
}

function managementMeetingReminderBadge(meeting){
    const message = managementMeetingReminder(meeting);
    if(!message) return "";

    return `
        <div class="management-meeting-reminder">
            ${escapeHTML(message)}
        </div>
    `;
}

function managementMeetingNotificationOptions(){
    const current = getManagementNotificationUser();
    return MANAGEMENT_USERS.map(function(user){
        return `<option value="${escapeHTML(user)}" ${user === current ? "selected" : ""}>${escapeHTML(user)}</option>`;
    }).join("");
}

function managementReminderStatusText(){
    const current = getManagementNotificationUser();
    return `Notifications for: <strong>${escapeHTML(current)}</strong>`;
}

function startManagementMeetingReminderWatcher(){
    if(window.__almManagementReminderWatcherStarted) return;
    window.__almManagementReminderWatcherStarted = true;

    const run = function(){
        if(typeof renderManagementMeetings === "function" && currentManagementTab === "meetings"){
            renderManagementMeetings();
        }
    };

    run();
    setInterval(run, 60000);
}

function managementToday(){
    return new Date().toISOString().split("T")[0];
}

function managementDate(value){
    if(!value) return "-";
    const p = String(value).split("-");
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : value;
}

function managementOverdue(task){
    return task.dueDate && task.status !== "Completed" && task.dueDate < managementToday();
}

function managementPriorityBadge(value){
    let cls = "badge-active";
    if(value === "Low") cls = "badge-completed";
    if(value === "High") cls = "badge-onhold";
    if(value === "Critical") cls = "badge-overdue";
    return `<span class="status-badge ${cls}">${escapeHTML(value || "Medium")}</span>`;
}

function managementStatusBadge(value){
    if(value === "Completed") return `<span class="status-badge badge-completed">Completed</span>`;
    if(value === "In Progress") return `<span class="status-badge badge-active">In Progress</span>`;
    if(value === "Overdue") return `<span class="status-badge badge-overdue">Overdue</span>`;
    return `<span class="status-badge badge-onhold">${escapeHTML(value || "Pending")}</span>`;
}

function managementMeetingBadge(value){
    if(value === "Completed") return `<span class="status-badge badge-completed">Completed</span>`;
    if(value === "Cancelled") return `<span class="status-badge badge-overdue">Cancelled</span>`;
    return `<span class="status-badge badge-active">Scheduled</span>`;
}

window.showManagementTasks = function(){
    if(almIsProjectManager()){ alert("Access denied. Management Tasks are not available to Project Managers."); return; }
    document.querySelectorAll(".menu button").forEach(function(btn){ btn.classList.remove("active"); });
    currentManagementTab = "tasks";
    renderManagementModule();
};

function renderManagementModule(){
    if(almIsProjectManager()){ alert("Access denied. Management Tasks are not available to Project Managers."); return; }
    const page = document.getElementById("pageContent");
    if(!page) return;

    const total = managementTasks.length;
    const pending = managementTasks.filter(t => t.status === "Pending" && !managementOverdue(t)).length;
    const progress = managementTasks.filter(t => t.status === "In Progress").length;
    const overdue = managementTasks.filter(t => managementOverdue(t)).length;
    const completed = managementTasks.filter(t => t.status === "Completed").length;
    const upcoming = managementMeetings.filter(m => m.status === "Scheduled" && m.date >= managementToday()).length;
    const activeMeetingReminders = managementMeetings.filter(function(m){
        return managementMeetingReminder(m);
    });

    page.innerHTML = `
        <div class="page-title">
            <div>
                <h1>☑ Management Tasks</h1>
                <p>Management tasks, schedules and meetings</p>
            </div>
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                <select onchange="setManagementNotificationUser(this.value)" style="min-width:220px" title="Select the manager using this ERP/browser">
                    ${managementMeetingNotificationOptions()}
                </select>
                <button class="btn btn-primary" onclick="createManagementTask()">+ New Task</button>
                <button class="btn btn-secondary" onclick="createManagementMeeting()">+ Schedule Meeting</button>
            </div>
        </div>

        ${activeMeetingReminders.length ? `
            <div class="management-main-meeting-alert">
                <div class="management-main-meeting-alert-title">🔴 MEETING REMINDER</div>
                ${activeMeetingReminders.map(function(m){
                    return `<div class="management-main-meeting-alert-row">
                        <strong>${escapeHTML(m.title || "Meeting")}</strong> — ${managementDate(m.date)} at ${escapeHTML(m.time || "-")}
                        <span>${escapeHTML(managementMeetingReminder(m))}</span>
                    </div>`;
                }).join("")}
            </div>
        ` : ""}

        <div class="management-kpi-grid" style="display:grid;grid-template-columns:repeat(6,1fr);gap:15px;margin-bottom:20px">
            ${managementKpi("Total Tasks", total)}
            ${managementKpi("Pending", pending)}
            ${managementKpi("In Progress", progress)}
            ${managementKpi("Overdue", overdue)}
            ${managementKpi("Completed", completed)}
            ${managementKpi("Upcoming Meetings", upcoming)}
        </div>

        <div class="panel" style="padding:0;overflow:hidden">
            <div style="display:flex;border-bottom:1px solid #e2e8f0;background:#f8fafc">
                <button onclick="switchManagementTab('tasks')" style="border:0;background:${currentManagementTab === "tasks" ? "#fff" : "transparent"};padding:15px 24px;font-weight:700;cursor:pointer;color:#17243a;border-bottom:3px solid ${currentManagementTab === "tasks" ? "#2563eb" : "transparent"}">☑ Tasks</button>
                <button onclick="switchManagementTab('meetings')" style="border:0;background:${currentManagementTab === "meetings" ? "#fff" : "transparent"};padding:15px 24px;font-weight:700;cursor:pointer;color:#17243a;border-bottom:3px solid ${currentManagementTab === "meetings" ? "#2563eb" : "transparent"}">📅 Meetings</button>
            <button
    onclick="switchManagementTab('instructions')"
    style="border:0;background:${currentManagementTab === 'instructions' ? '#fff' : 'transparent'};padding:15px 24px;font-weight:700;cursor:pointer;color:#17243a;border-bottom:3px solid ${currentManagementTab === 'instructions' ? '#2563eb' : 'transparent'};">
    📢 Requests & Instructions
</button>
            </div>
            <div id="managementTabContent" style="padding:20px"></div>
        </div>
    `;

   if(currentManagementTab === "meetings"){
    renderManagementMeetings();
}
else if(currentManagementTab === "instructions"){
    renderManagementInstructions();
}
else{
    renderManagementTasks();
}
}
function managementKpi(title, value){
    return `<div class="panel" style="margin:0;padding:18px"><div style="color:#64748b;font-size:12px">${title}</div><div style="font-size:27px;font-weight:700;margin-top:5px">${value}</div></div>`;
}
/* =====================================================
   MANAGEMENT REQUESTS & INSTRUCTIONS
===================================================== */

function getManagementInstructionType(from, to){
    const wael = "Wael Mansour (MD)";
    const karim = "Karim Mansour (OM)";
    const anass = "Anass Shoufi (GM)";

    if(from === to){
        return null;
    }

    if(from === anass && (to === karim || to === wael)){
        return "Request";
    }

   
if(
    from === wael &&
    (
        to === karim ||
        to === anass ||
        to === "Shadi Diab (Admin)"
    )
){
    return "Instruction";
}


   
if(
    from === karim &&
    (
        to === anass ||
        to === "Shadi Diab (Admin)"
    )
){
    return "Instruction";
}


    if(from === karim && to === wael){
        return "Request";
    }

    return "Request";
}


function renderManagementInstructions(){

    const container = document.getElementById("managementTabContent");
    if(!container) return;

   
const total = managementInstructions.length;

const pending = managementInstructions.reduce((count, item) => {
    if(Array.isArray(item.recipients)){
        return count + item.recipients.filter(
            r => r.acknowledgement !== "Acknowledged"
        ).length;
    }

    return count + (
        item.acknowledgement === "Acknowledged" ? 0 : 1
    );
}, 0);

const completed = managementInstructions.reduce((count, item) => {
    if(Array.isArray(item.recipients)){
        return count + item.recipients.filter(
            r => r.status === "Completed"
        ).length;
    }

    return count + (
        item.status === "Completed" ? 1 : 0
    );
}, 0);

 

    const esc = value => escapeHTML(String(value ?? ""));

    const rows = managementInstructions.length
        ? [...managementInstructions].reverse().map(item => `
            <tr>
                <td>${esc(item.id)}</td>
                <td>${esc(item.type)}</td>
                <td>${esc(item.title)}</td>
                <td>${esc(item.from)}</td>
               

<td>
    ${
        Array.isArray(item.recipients)
            ? item.recipients.map(r => `
                <div style="
                    display:flex;
                    align-items:center;
                    gap:7px;
                    padding:5px 8px;
                    margin-bottom:5px;
                    background:#F1F5F9;
                    border:1px solid #E2E8F0;
                    border-radius:6px;
                    white-space:nowrap;
                    font-size:12px;
                ">
                    <span style="
                        width:7px;
                        height:7px;
                        border-radius:50%;
                        background:#2563EB;
                        flex-shrink:0;
                    "></span>
                    <span>${esc(r.name)}</span>
                </div>
            `).join("")
            : esc(item.to)
    }
</td>


                <td>${esc(item.priority)}</td>
                <td>${esc(item.dueDate)}</td>
                
<td>
    ${
        Array.isArray(item.recipients)
            ? item.recipients.map((r, recipientIndex) => `
               
<div style="
    display:flex;
    flex-direction:column;
    align-items:flex-start;
    gap:6px;
    margin-bottom:6px;
    padding:8px;
    border-radius:7px;
    background:#F8FAFC;
    border:1px solid #E2E8F0;
    white-space:normal;
">

                    <span style="
                        color:${r.status === "Completed" ? "#15803D" : "#D97706"};
                        font-weight:700;
                        font-size:12px;
                   
">${esc(r.status)}</span>
${
    r.status === "Completed" ? `
        <div style="
            font-size:11px;
            color:#475569;
            line-height:1.6;
            max-width:260px;
            white-space:normal;
            overflow-wrap:anywhere;
            border-top:1px solid #E2E8F0;
            padding-top:6px;
        ">
            <div><strong>Completed By:</strong> ${esc(r.completedBy || r.name || "N/A")}</div>
            <div><strong>Completion Date:</strong> ${
                r.completedAt
                    ? new Date(r.completedAt).toLocaleString()
                    : "N/A"
            }</div>
            <div><strong>Type:</strong> ${esc(r.completionType || "N/A")}</div>
            <div><strong>Reason:</strong> ${esc(r.completionReason || "N/A")}</div>
        </div>
    ` : ""
}
${
    r.status !== "Completed" &&
    r.acknowledgement === "Acknowledged"
        ? `
            <button
                type="button"
                class="btn btn-primary"
                style="display:block;margin:0;padding:6px 8px;font-size:11px;white-space:nowrap;max-width:100%"
                onclick="completeManagementInstruction('${item.id}', ${recipientIndex})"
            >Mark as Completed</button>
        `
        : ""
}
</div>

                </div>
            `).join("")
            : esc(item.status)
    }
</td>

<td>
    ${
        Array.isArray(item.recipients)
           ? item.recipients.map((r, recipientIndex) => `
                <div style="
                    display:flex;
                    align-items:center;
                    padding:6px 8px;
                    margin-bottom:5px;
                    border:1px solid #E2E8F0;
                    border-radius:7px;
                    background:#F8FAFC;
                    color:${r.acknowledgement === "Acknowledged" ? "#15803D" : "#64748B"};
                    font-size:12px;
                    font-weight:700;
                    white-space:nowrap;
                ">
                    
${
    r.acknowledgement === "Acknowledged"
        ? `<span style="
            display:inline-block;
            padding:6px 8px;
            border-radius:7px;
            border:1px solid #BBF7D0;
            background:#F0FDF4;
            color:#15803D;
            font-size:12px;
            font-weight:700;
            white-space:nowrap;
        ">Acknowledged</span>`
        : `<button
            type="button"
            class="btn btn-primary"
            style="
                padding:6px 9px;
                font-size:11px;
                white-space:nowrap;
            "
           onclick="acknowledgeManagementInstruction('${item.id}', ${recipientIndex});"
        >Acknowledge</button>`
}

                </div>
            `).join("")
            : esc(item.acknowledgement)
    }
</td>
        <td style="padding:12px;min-width:210px">
            <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button
                    type="button"
                    class="btn btn-primary"
                    style="padding:6px 9px;font-size:11px"
                    onclick="viewManagementInstruction('${item.id}')"
                >View</button>

                <button
                    type="button"
                    class="btn btn-secondary"
                    style="padding:6px 9px;font-size:11px"
                    onclick="openManagementInstructionForm('${item.id}')"
                >Edit</button>

                <button
                    type="button"
                    class="btn btn-secondary"
                    style="padding:6px 9px;font-size:11px;color:#DC2626"
                    onclick="deleteManagementInstruction('${item.id}')"
                >Delete</button>
            </div>
        </td>

            </tr>
        `).join("")
        : `
            <tr>
                <td colspan="9" style="text-align:center;padding:28px;color:#64748B">
                    No requests or instructions yet.
                </td>
            </tr>
        `;

    container.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:22px">
            <div>
                <h2 style="margin:0 0 6px;color:#10254A;font-size:23px;font-weight:850">
                    📢 Requests & Instructions
                </h2>
                <p style="margin:0;color:#64748B;font-size:13px">
                    Official management requests, instructions and acknowledgements.
                </p>
            </div>
            <button class="btn btn-primary" onclick="openManagementInstructionForm()">
                + New Request / Instruction
            </button>
        </div>

        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-bottom:22px">
            <div class="panel" style="padding:18px;margin:0">
                <div style="color:#64748B;font-size:11px;font-weight:800">TOTAL</div>
                <div style="font-size:28px;font-weight:850;color:#10254A">${total}</div>
            </div>
            <div class="panel" style="padding:18px;margin:0">
                <div style="color:#64748B;font-size:11px;font-weight:800">AWAITING ACKNOWLEDGEMENT</div>
                <div style="font-size:28px;font-weight:850;color:#D97706">${pending}</div>
            </div>
            <div class="panel" style="padding:18px;margin:0">
                <div style="color:#64748B;font-size:11px;font-weight:800">COMPLETED</div>
                <div style="font-size:28px;font-weight:850;color:#15803D">${completed}</div>
            </div>
        </div>

        <div class="panel" style="padding:22px;margin:0">
            <div style="color:#10254A;font-size:17px;font-weight:850;margin-bottom:14px">
                Management Register
            </div>
            <div style="overflow-x:auto">
                <table style="width:100%;border-collapse:collapse;min-width:1000px">
                    <thead>
                        <tr style="background:#F1F5F9;text-align:left">
                            <th style="padding:12px">ID</th>
                            <th style="padding:12px">Type</th>
                            <th style="padding:12px">Title</th>
                            <th style="padding:12px">Issued By</th>
                            <th style="padding:12px">Assigned To</th>
                            <th style="padding:12px">Priority</th>
                            <th style="padding:12px">Due Date</th>
                            <th style="padding:12px">Status</th>
                            <th style="padding:12px">Acknowledgement</th>
                            <th style="padding:12px">Actions</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        </div>
    `;
}

        
window.openManagementInstructionForm = function(instructionId = null){
window.managementInstructionEditId = instructionId;
    const modal = document.createElement("div");
    modal.id = "managementInstructionModal";
    modal.className = "modal-overlay";
    modal.style.display = "flex";

    modal.innerHTML = `
     
<div class="modal" style="max-width:800px;width:95%;max-height:90vh;display:flex;flex-direction:column;overflow:hidden">

            <div class="modal-header">
                <h2>New Request / Instruction</h2>
                <button type="button" class="close"
                    onclick="closeManagementInstructionForm()">×</button>
            </div>

            
<form onsubmit="saveManagementInstruction(event)" style="display:flex;flex-direction:column;flex:1;min-height:0;overflow:hidden">

               
<div class="modal-body" style="overflow-y:auto;flex:1;min-height:0">


                    <div class="form-group">
                        <label>Issued By *</label>
                        <select id="instructionFrom" required
                            onchange="updateManagementInstructionType()">
                            ${MANAGEMENT_USERS.map(u =>
                                `<option value="${escapeHTML(u)}">${escapeHTML(u)}</option>`
                            ).join("")}
                        </select>
                    </div>

                    <div class="form-group">
                       

<label>Assigned To *</label>

<div id="instructionRecipients"
    style="
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:10px;
        padding:14px;
        border:1px solid #CBD5E1;
        border-radius:10px;
        background:#F8FAFC;
    ">
    ${MANAGEMENT_USERS.map(u => `
        <label style="
            display:flex;
            align-items:center;
            gap:10px;
            padding:10px 12px;
            background:#FFFFFF;
            border:1px solid #E2E8F0;
            border-radius:8px;
            cursor:pointer;
            font-weight:500;
        ">
            <input
                type="checkbox"
                name="instructionRecipient"
                value="${escapeHTML(u)}"
                onchange="updateManagementInstructionType()"
                style="width:17px;height:17px;accent-color:#2563EB;flex-shrink:0">
            <span>${escapeHTML(u)}</span>
        </label>
    `).join("")}
</div>

<small style="display:block;margin-top:7px;color:#64748B">
    Select one or more managers.
</small>


                    </div>

                    <div class="form-group">
                        <label>Message Type</label>
                        <input id="instructionType" readonly
                            style="font-weight:800;background:#F1F5F9">
                    </div>

                    <div class="form-group">
                        <label>Title *</label>
                        <input id="instructionTitle" required
                            maxlength="200"
                            placeholder="Enter request or instruction title">
                    </div>

                    <div class="form-group">
                        <label>Description / Details *</label>
                        <textarea id="instructionDescription" required rows="5"
                            placeholder="Explain what is required"></textarea>
                    </div>

                    <div class="form-grid">
                        <div class="form-group">
                            <label>Priority</label>
                            <select id="instructionPriority">
                                <option>Medium</option>
                                <option>High</option>
                                <option>Low</option>
                            </select>
                        </div>

                        <div class="form-group">
                            <label>Due Date *</label>
                            <input id="instructionDueDate" type="date" required>
                        </div>
                    </div>
                </div>

                
<div class="modal-footer" style="flex-shrink:0;display:flex;justify-content:flex-end;gap:12px;background:#FFFFFF;border-top:1px solid #E2E8F0;padding:16px 22px;position:relative;z-index:2">

                    <button type="button" class="btn btn-secondary"
                        onclick="closeManagementInstructionForm()">Cancel</button>
                    <button type="submit" class="btn btn-primary">
                        Save Request / Instruction
                    </button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(modal);
    if (instructionId !== null) {
    const instruction = managementInstructions.find(
        item => String(item.id) === String(instructionId)
    );

    if (!instruction) {
        alert("Request / Instruction not found.");
        closeManagementInstructionForm();
        return;
    }

    document.querySelector("#managementInstructionModal h2").textContent =
        "Edit Request / Instruction";

    const titleInput = document.getElementById("instructionTitle");
    const descriptionInput = document.getElementById("instructionDescription");
    const priorityInput = document.getElementById("instructionPriority");
    const dueDateInput = document.getElementById("instructionDueDate");

    if (titleInput) titleInput.value = instruction.title || "";
    if (descriptionInput) descriptionInput.value = instruction.description || "";
    if (priorityInput) priorityInput.value = instruction.priority || "";
    if (dueDateInput) dueDateInput.value = instruction.dueDate || "";

    document.querySelectorAll(
        'input[name="instructionRecipient"]'
    ).forEach(input => {
        input.checked = Array.isArray(instruction.recipients)
            ? instruction.recipients.some(r => r.name === input.value)
            : String(instruction.to || "")
                .split(", ")
                .includes(input.value);
    });

    const senderInput = document.getElementById("instructionFrom");
    if (senderInput) senderInput.value = instruction.from || "";
}

    modal.addEventListener("click", function(e){
        if(e.target === modal) closeManagementInstructionForm();
    });

    updateManagementInstructionType();
};

window.closeManagementInstructionForm = function(){
    document.getElementById("managementInstructionModal")?.remove();
    window.managementInstructionEditId = null;
};


window.updateManagementInstructionType = function(){

    const from = document.getElementById("instructionFrom")?.value;
    const typeInput = document.getElementById("instructionType");

    if(!typeInput) return;

    const recipients = Array.from(
        document.querySelectorAll(
            'input[name="instructionRecipient"]:checked'
        )
    ).map(input => input.value);

    if(!from || recipients.length === 0){
        typeInput.value = "Select recipient(s)";
        return;
    }

    if(recipients.includes(from)){
        typeInput.value = "Unselect the sender";
        return;
    }

    const types = [
        ...new Set(
            recipients.map(to =>
                getManagementInstructionType(from, to)
            )
        )
    ];

    typeInput.value = types.join(" / ");
};

        


window.saveManagementInstruction = function(event){

    event.preventDefault();

    const from = document.getElementById("instructionFrom").value;

    const recipients = Array.from(
        document.querySelectorAll(
            'input[name="instructionRecipient"]:checked'
        )
    ).map(input => input.value);

    if(recipients.length === 0){
        alert("Please select at least one recipient.");
        return;
    }

    if(recipients.includes(from)){
        alert("The sender cannot be selected as a recipient.");
        return;
    }

    const title = document.getElementById("instructionTitle").value.trim();
    const description = document.getElementById("instructionDescription").value.trim();
    const priority = document.getElementById("instructionPriority").value;
    const dueDate = document.getElementById("instructionDueDate").value;

    if(!title || !description || !dueDate){
        alert("Please complete all required fields.");
        return;
    }

    const editingInstructionId = window.managementInstructionEditId ?? null;

const existingInstruction = editingInstructionId !== null
    ? managementInstructions.find(
        item => String(item.id) === String(editingInstructionId)
    )
    : null;

const recipientDetails = recipients.map(to => {
    const existingRecipient = existingInstruction &&
        Array.isArray(existingInstruction.recipients)
        ? existingInstruction.recipients.find(r => r.name === to)
        : null;

    return {
        name: to,
        type: getManagementInstructionType(from, to),
        acknowledgement: existingRecipient?.acknowledgement || "Pending",
        status: existingRecipient?.status || "Pending",
        ...(existingRecipient?.completedBy ? { completedBy: existingRecipient.completedBy } : {}),
        ...(existingRecipient?.completedAt ? { completedAt: existingRecipient.completedAt } : {}),
        ...(existingRecipient?.completionType ? { completionType: existingRecipient.completionType } : {}),
        ...(existingRecipient?.completionReason ? { completionReason: existingRecipient.completionReason } : {})
    };
});

   const instruction = {
    id: existingInstruction ? existingInstruction.id : Date.now(),
    from: from,
    to: recipients.join(", "),
    recipients: recipientDetails,
    type: [...new Set(
        recipientDetails.map(r => r.type)
    )].join(" / "),
    title: title,
    description: description,
    priority: priority,
    dueDate: dueDate,
    status: existingInstruction
        ? (
            recipientDetails.every(r => r.status === "Completed")
                ? "Completed"
                : "Pending"
        )
        : "Pending",
    acknowledgement: existingInstruction
        ? existingInstruction.acknowledgement
        : "Pending",
    createdAt: existingInstruction
        ? existingInstruction.createdAt
        : new Date().toISOString()
};

if (existingInstruction) {
    const instructionIndex = managementInstructions.findIndex(
        item => String(item.id) === String(existingInstruction.id)
    );

    if (instructionIndex === -1) {
        alert("Request / Instruction not found.");
        return;
    }

    managementInstructions[instructionIndex] = instruction;
} else {
    managementInstructions.push(instruction);
}
    persistManagement();
window.managementInstructionEditId = null;
    closeManagementInstructionForm();
    renderManagementInstructions();

    alert("Request / Instruction saved successfully.");
};
 
window.viewManagementInstruction = function(instructionId){

    const instruction = managementInstructions.find(
        item => String(item.id) === String(instructionId)
    );

    if(!instruction){
        alert("Request / Instruction not found.");
        return;
    }

    const recipients = Array.isArray(instruction.recipients)
        ? instruction.recipients
        : [];

    const details = `
        <div style="display:grid;gap:12px">

            <div>
                <strong>ID:</strong>
                ${escapeHTML(String(instruction.id ?? ""))}
            </div>

            <div>
                <strong>Type:</strong>
                ${escapeHTML(instruction.type || "")}
            </div>

            <div>
                <strong>Title:</strong>
                ${escapeHTML(instruction.title || "")}
            </div>

            <div>
                <strong>From:</strong>
                ${escapeHTML(instruction.from || "")}
            </div>

            <div>
                <strong>Recipients:</strong>
                ${escapeHTML(instruction.to || "")}
            </div>

            <div>
                <strong>Description:</strong>
                <div style="white-space:pre-wrap;margin-top:5px">
                    ${escapeHTML(instruction.description || "N/A")}
                </div>
            </div>

            <div>
                <strong>Priority:</strong>
                ${escapeHTML(instruction.priority || "")}
            </div>

            <div>
                <strong>Due Date:</strong>
                ${escapeHTML(instruction.dueDate || "N/A")}
            </div>

            <div>
                <strong>Created At:</strong>
                ${escapeHTML(
                    instruction.createdAt
                        ? new Date(instruction.createdAt).toLocaleString()
                        : "N/A"
                )}
            </div>

            <hr>

            <h3 style="margin:0">Recipient Details</h3>

            ${
                recipients.length
                    ? recipients.map(r => `
                        <div style="
                            padding:12px;
                            border:1px solid #E2E8F0;
                            border-radius:8px;
                            display:grid;
                            gap:7px;
                        ">
                            <div><strong>Name:</strong> ${escapeHTML(r.name || "")}</div>
                            <div><strong>Recipient Type:</strong> ${escapeHTML(r.type || "N/A")}</div>
                            <div><strong>Acknowledgement:</strong> ${escapeHTML(r.acknowledgement || "Pending")}</div>
                            <div><strong>Status:</strong> ${escapeHTML(r.status || "Pending")}</div>

                            ${
                                r.status === "Completed"
                                    ? `
                                        <div><strong>Completed By:</strong> ${escapeHTML(r.completedBy || r.name || "N/A")}</div>
                                        <div><strong>Completion Date:</strong> ${escapeHTML(
                                            r.completedAt
                                                ? new Date(r.completedAt).toLocaleString()
                                                : "N/A"
                                        )}</div>
                                        <div><strong>Completion Type:</strong> ${escapeHTML(r.completionType || "N/A")}</div>
                                        <div><strong>Completion Reason:</strong> <span style="white-space:pre-wrap">${escapeHTML(r.completionReason || "N/A")}</span></div>
                                    `
                                    : ""
                            }
                        </div>
                    `).join("")
                    : `<div>${escapeHTML(instruction.acknowledgement || "Pending")}</div>`
            }

        </div>
    `;

    const modal = document.createElement("div");
    modal.id = "viewManagementInstructionModal";
    modal.className = "modal-overlay";
    modal.style.display = "flex";

    modal.innerHTML = `
        <div class="modal" style="
            max-width:700px;
            width:95%;
            max-height:90vh;
            overflow-y:auto;
        ">
            <div class="modal-header">
                <h2>View Request / Instruction</h2>
                <button type="button" class="close"
                    onclick="document.getElementById('viewManagementInstructionModal')?.remove()">
                    ×
                </button>
            </div>

            <div class="modal-body">
                ${details}
            </div>

            <div class="modal-footer" style="display:flex;justify-content:flex-end">
                <button type="button" class="btn btn-secondary"
                    onclick="document.getElementById('viewManagementInstructionModal')?.remove()">
                    Close
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
};

window.deleteManagementInstruction = function(instructionId){

    const instruction = managementInstructions.find(
        item => String(item.id) === String(instructionId)
    );

    if(!instruction){
        alert("Request / Instruction not found.");
        return;
    }

    const recipients = Array.isArray(instruction.recipients)
        ? instruction.recipients
        : [];

    const hasAcknowledged = recipients.some(
        r => r.acknowledgement === "Acknowledged"
    );

    const hasCompleted = recipients.some(
        r => r.status === "Completed"
    );

    if(hasAcknowledged || hasCompleted){
        alert(
            "This request / instruction cannot be deleted because at least one recipient has acknowledged or completed it. This protects the management audit trail."
        );
        return;
    }

    const confirmed = confirm(
        "Are you sure you want to delete this request / instruction?\n\n" +
        "ID: " + instruction.id + "\n" +
        "Title: " + (instruction.title || "Untitled") +
        "\n\nThis action cannot be undone."
    );

    if(!confirmed) return;

    const instructionIndex = managementInstructions.findIndex(
        item => String(item.id) === String(instructionId)
    );

    if(instructionIndex === -1){
        alert("Request / Instruction not found.");
        return;
    }

    managementInstructions.splice(instructionIndex, 1);

    persistManagement();
    renderManagementInstructions();

    alert("Request / Instruction deleted successfully.");
};

window.acknowledgeManagementInstruction = function(instructionId, recipientIndex){

    const instruction = managementInstructions.find(
        item => String(item.id) === String(instructionId)
    );

    if(!instruction || !Array.isArray(instruction.recipients)){
        alert("Instruction or recipient not found.");
        return;
    }

    const recipient = instruction.recipients[recipientIndex];

    if(!recipient){
        alert("Recipient not found.");
        return;
    }

    if(recipient.acknowledgement === "Acknowledged"){
        alert("This recipient has already acknowledged receipt.");
        return;
    }

    const confirmed = confirm(
        "Confirm receipt for " + recipient.name + "?"
    );

    if(!confirmed) return;

    recipient.acknowledgement = "Acknowledged";

    persistManagement();
    renderManagementInstructions();
};


window.completeManagementInstruction = function(instructionId, recipientIndex){

    const instruction = managementInstructions.find(
        item => String(item.id) === String(instructionId)
    );

    if(!instruction || !Array.isArray(instruction.recipients)){
        alert("Instruction or recipient not found.");
        return;
    }

    const recipient = instruction.recipients[recipientIndex];

    if(!recipient){
        alert("Recipient not found.");
        return;
    }

    if(recipient.acknowledgement !== "Acknowledged"){
        alert("The recipient must acknowledge receipt before completing the task.");
        return;
    }

    if(recipient.status === "Completed"){
        alert("This task is already completed.");
        return;
    }

    const modal = document.createElement("div");
    modal.id = "completionDecisionModal";
    modal.className = "modal-overlay";
    modal.style.display = "flex";

    const multipleRecipients = instruction.recipients.length > 1;

    modal.innerHTML = `
        <div class="modal" style="max-width:650px;width:95%;max-height:90vh;overflow-y:auto">
            <div class="modal-header">
                <h2>Complete Assigned Task</h2>
                <button type="button" class="close"
                    onclick="document.getElementById('completionDecisionModal')?.remove()">×</button>
            </div>

            <form id="completionDecisionForm">
                <div class="modal-body">

                    <div style="margin-bottom:16px;padding:12px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px">
                        <div style="font-size:12px;color:#64748B;margin-bottom:4px">TASK</div>
                        <div style="font-weight:800;color:#10254A">${escapeHTML(instruction.title || "")}</div>
                        <div style="font-size:13px;margin-top:6px">Completed by: ${escapeHTML(recipient.name)}</div>
                    </div>

                    <div class="form-group">
                        <label>Completion Type *</label>
                        <select id="completionType" required
                            style="width:100%"
                            onchange="updateCompletionReasonLabel()">
                            <option value="Independent Completion">Independent Completion — no further input required</option>
                            <option value="Joint Completion">Joint Completion — other managers' input is still required</option>
                        </select>
                    </div>

                    <div class="form-group">
                        <label id="completionReasonLabel">Reason for independent completion *</label>
                        <textarea id="completionReason" required rows="4"
                            placeholder="Explain why the other assigned managers' input is not required."
                            style="width:100%"></textarea>
                    </div>

                    ${multipleRecipients ? `
                        <div style="font-size:12px;color:#64748B;padding:10px;background:#F8FAFC;border-radius:8px">
                            Other recipients' statuses will remain unchanged. If you select Independent Completion, your reason will be recorded for management review.
                        </div>
                    ` : ""}
                </div>

                <div class="modal-footer" style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap">
                    <button type="button" class="btn btn-secondary"
                        onclick="document.getElementById('completionDecisionModal')?.remove()">Cancel</button>
                    <button type="submit" class="btn btn-primary">
                        Confirm Completion
                    </button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(modal);

    document.getElementById("completionDecisionForm").onsubmit = function(event){
        event.preventDefault();

        const completionType = document.getElementById("completionType").value;
        const reason = document.getElementById("completionReason").value.trim();

        if(!reason){
            alert("Please provide the completion reason.");
            return;
        }

        recipient.status = "Completed";
        recipient.completedBy = recipient.name;
        recipient.completedAt = new Date().toISOString();
        recipient.completionType = completionType;
        recipient.completionReason = reason;

        instruction.status = instruction.recipients.every(
            r => r.status === "Completed"
        ) ? "Completed" : "Pending";

        persistManagement();

        modal.remove();
        renderManagementInstructions();

        alert("Completion recorded successfully.");
    };
};

window.updateCompletionReasonLabel = function(){

    const type = document.getElementById("completionType")?.value;
    const label = document.getElementById("completionReasonLabel");
    const textarea = document.getElementById("completionReason");

    if(!label || !textarea) return;

    if(type === "Independent Completion"){
        label.textContent = "Reason why other managers' input is not required *";
        textarea.placeholder = "Explain why the task is complete and why no further input from the other assigned managers is needed.";
    }else{
        label.textContent = "Completed work and remaining coordination *";
        textarea.placeholder = "Describe the part you completed and what input is still required from the other managers.";
    }
};


 


window.switchManagementTab = function(tab){
    const allowedTabs = [
        "tasks",
        "meetings",
        "instructions"
    ];

    currentManagementTab = allowedTabs.includes(tab)
        ? tab
        : "tasks";

    renderManagementModule();
};
/* =====================================================
   TASKS
===================================================== */

function renderManagementTasks(){
    const area = document.getElementById("managementTabContent");
    if(!area) return;

    const filter = document.getElementById("managementTaskFilter")?.value || "All";
    let tasks = managementTasks.slice();
    if(filter !== "All") tasks = tasks.filter(t => t.assignedTo === filter);

    tasks.sort((a,b) => (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31"));

    area.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:15px;flex-wrap:wrap;margin-bottom:20px">
            <div><h2>Management Tasks</h2><p style="color:#64748b;font-size:13px;margin-top:4px">Tasks assigned to the management team</p></div>
            <select id="managementTaskFilter" onchange="renderManagementTasks()" style="min-width:220px">
                <option value="All">All Managers</option>
                ${MANAGEMENT_USERS.map(u => `<option value="${escapeHTML(u)}" ${u === filter ? "selected" : ""}>${escapeHTML(u)}</option>`).join("")}
            </select>
        </div>

        ${tasks.length === 0 ? `
            <div class="empty"><div style="font-size:45px">☑</div><h3>No management tasks</h3><p>Create the first management task.</p></div>
        ` : `
            <div style="overflow-x:auto">
                <table>
                    <thead><tr><th>Task</th><th>Assigned To</th><th>Priority</th><th>Status</th><th>Start Date</th><th>Due Date</th><th>Actions</th></tr></thead>
                    <tbody>
                        ${tasks.map(task => {
                            const overdue = managementOverdue(task);
                            return `<tr>
                                <td><strong>${escapeHTML(task.title || "-")}</strong>${task.description ? `<div style="margin-top:4px;color:#64748b;font-size:13px">${escapeHTML(task.description)}</div>` : ""}</td>
                                <td>${escapeHTML(task.assignedTo || "-")}</td>
                                <td>${managementPriorityBadge(task.priority)}</td>
                                <td>${overdue ? managementStatusBadge("Overdue") : managementStatusBadge(task.status)}</td>
                                <td>${managementDate(task.startDate)}</td>
                                <td><span style="${overdue ? "color:#dc2626;font-weight:700" : ""}">${managementDate(task.dueDate)}</span></td>
                                <td><div class="actions">
                                    <button class="action-btn" onclick="editManagementTask('${task.id}')">Edit</button>
                                    ${task.status !== "Completed" ? `<button class="action-btn" onclick="completeManagementTask('${task.id}')">Complete</button>` : ""}
                                    <button class="action-btn" onclick="deleteManagementTask('${task.id}')">Delete</button>
                                </div></td>
                            </tr>`;
                        }).join("")}
                    </tbody>
                </table>
            </div>
        `}
    `;
}

window.createManagementTask = function(){
    const title = prompt("Task Title:");
    if(title === null) return;
    if(!title.trim()){ alert("Task title is required."); return; }

    const description = prompt("Description:", "");
    if(description === null) return;

    const assignedTo = prompt("Assigned To:\n\n1. Anass Shoufi (GM)\n2. Wael Mansour (MD)\n3. Karim Mansour (OM)\n\nEnter 1, 2 or 3:", "1");
    if(assignedTo === null) return;
    const userMap = {"1":MANAGEMENT_USERS[0],"2":MANAGEMENT_USERS[1],"3":MANAGEMENT_USERS[2]};
    const manager = userMap[String(assignedTo).trim()];
    if(!manager){ alert("Please select 1, 2 or 3."); return; }

    const priority = prompt("Priority:\nLow / Medium / High / Critical", "Medium");
    if(priority === null) return;
    const status = prompt("Status:\nPending / In Progress / Completed / On Hold", "Pending");
    if(status === null) return;
    const startDate = prompt("Start Date (YYYY-MM-DD):", managementToday());
    if(startDate === null) return;
    const dueDate = prompt("Due Date (YYYY-MM-DD):", "");
    if(dueDate === null) return;
    const remarks = prompt("Remarks:", "");
    if(remarks === null) return;

    managementTasks.push({
        id:"mtask-" + Date.now() + "-" + Math.random().toString(36).substring(2,8),
        title:title.trim(), description:description.trim(), assignedTo:manager,
        priority:priority.trim(), status:status.trim(), startDate:startDate.trim(),
        dueDate:dueDate.trim(), remarks:remarks.trim(), createdDate:managementToday(), completedDate:""
    });

    persistManagement();
    renderManagementModule();
};

/* =====================================================
   MANAGEMENT TASK FORM
===================================================== */

function openManagementTaskForm(task = null){

    const isEdit = !!task;

    const modal =
        document.createElement("div");

    modal.id =
        "managementTaskModal";

    modal.className =
        "modal-overlay";

    modal.style.display =
        "flex";


    modal.innerHTML = `

        <div
            class="modal"
            style="
                max-width:850px;
                width:95%;
            "
        >

            <div class="modal-header">

                <h2>

                    ${
                        isEdit
                        ? "✏️ Edit Management Task"
                        : "☑ New Management Task"
                    }

                </h2>

                <button
                    class="close"
                    type="button"
                    onclick="
                        closeManagementTaskForm()
                    "
                >
                    ×
                </button>

            </div>


            <form
                onsubmit="
                    saveManagementTaskForm(
                        event,
                        ${isEdit ? `'${task.id}'` : "null"}
                    )
                "
            >

                <div class="modal-body">

                    <div class="form-grid">


                        <!-- TASK TITLE -->

                        <div class="form-group full">

                            <label>
                                Task Title *
                            </label>

                            <input
                                id="managementTaskTitle"
                                type="text"
                                required
                                value="${escapeHTML(
                                    task?.title || ""
                                )}"
                                placeholder="
                                    Enter task title
                                "
                            >

                        </div>


                        <!-- DESCRIPTION -->

                        <div class="form-group full">

                            <label>
                                Description
                            </label>

                            <textarea
                                id="managementTaskDescription"
                                rows="4"
                                placeholder="
                                    Describe the task
                                "
                            >${escapeHTML(
                                task?.description || ""
                            )}</textarea>

                        </div>


                        <!-- ASSIGNED TO -->

                        <div class="form-group">

                            <label>
                                Assigned To *
                            </label>

                            <select
                                id="managementTaskAssignedTo"
                                required
                            >

                                ${MANAGEMENT_USERS.map(
                                    function(user){

                                        return `
                                            <option
                                                value="${escapeHTML(user)}"
                                                ${
                                                    (
                                                        task?.assignedTo ||
                                                        MANAGEMENT_USERS[0]
                                                    ) === user
                                                    ? "selected"
                                                    : ""
                                                }
                                            >
                                                ${escapeHTML(user)}
                                            </option>
                                        `;

                                    }
                                ).join("")}

                            </select>

                        </div>


                        <!-- PRIORITY -->

                        <div class="form-group">

                            <label>
                                Priority
                            </label>

                            <select
                                id="managementTaskPriority"
                            >

                                <option
                                    value="Low"
                                    ${
                                        task?.priority === "Low"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    Low
                                </option>

                                <option
                                    value="Medium"
                                    ${
                                        !task ||
                                        task.priority === "Medium"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    Medium
                                </option>

                                <option
                                    value="High"
                                    ${
                                        task?.priority === "High"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    High
                                </option>

                                <option
                                    value="Critical"
                                    ${
                                        task?.priority === "Critical"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    Critical
                                </option>

                            </select>

                        </div>


                        <!-- STATUS -->

                        <div class="form-group">

                            <label>
                                Status
                            </label>

                            <select
                                id="managementTaskStatus"
                            >

                                <option
                                    value="Pending"
                                    ${
                                        !task ||
                                        task.status === "Pending"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    Pending
                                </option>

                                <option
                                    value="In Progress"
                                    ${
                                        task?.status === "In Progress"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    In Progress
                                </option>

                                <option
                                    value="Completed"
                                    ${
                                        task?.status === "Completed"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    Completed
                                </option>

                                <option
                                    value="On Hold"
                                    ${
                                        task?.status === "On Hold"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    On Hold
                                </option>

                            </select>

                        </div>


                        <!-- START DATE -->

                        <div class="form-group">

                            <label>
                                Start Date
                            </label>

                            <input
                                id="managementTaskStartDate"
                                type="date"
                                value="${escapeHTML(
                                    task?.startDate || ""
                                )}"
                            >

                        </div>


                        <!-- DUE DATE -->

                        <div class="form-group">

                            <label>
                                Due Date
                            </label>

                            <input
                                id="managementTaskDueDate"
                                type="date"
                                value="${escapeHTML(
                                    task?.dueDate || ""
                                )}"
                            >

                        </div>


                        <!-- REMARKS -->

                        <div class="form-group full">

                            <label>
                                Remarks
                            </label>

                            <textarea
                                id="managementTaskRemarks"
                                rows="4"
                                placeholder="
                                    Additional remarks...
                                "
                            >${escapeHTML(
                                task?.remarks || ""
                            )}</textarea>

                        </div>

                    </div>

                </div>


                <div class="modal-footer">

                    <button
                        type="button"
                        class="btn btn-secondary"
                        onclick="
                            closeManagementTaskForm()
                        "
                    >
                        Cancel
                    </button>


                    <button
                        type="submit"
                        class="btn btn-primary"
                    >

                        ${
                            isEdit
                            ? "Save Changes"
                            : "Create Task"
                        }

                    </button>

                </div>

            </form>

        </div>

    `;


    document.body.appendChild(modal);


    modal.addEventListener(
        "click",
        function(event){

            if(event.target === modal){

                closeManagementTaskForm();

            }

        }
    );

}


/* =====================================================
   CLOSE TASK FORM
===================================================== */

window.closeManagementTaskForm = function(){

    const modal =
        document.getElementById(
            "managementTaskModal"
        );

    if(modal){

        modal.remove();

    }

};


/* =====================================================
   CREATE TASK
===================================================== */

window.createManagementTask = function(){

    openManagementTaskForm();

};


/* =====================================================
   SAVE TASK
===================================================== */

window.saveManagementTaskForm = function(
    event,
    taskId
){

    event.preventDefault();


    const title =
        document
            .getElementById(
                "managementTaskTitle"
            )
            .value
            .trim();


    const description =
        document
            .getElementById(
                "managementTaskDescription"
            )
            .value
            .trim();


    const assignedTo =
        document
            .getElementById(
                "managementTaskAssignedTo"
            )
            .value;


    const priority =
        document
            .getElementById(
                "managementTaskPriority"
            )
            .value;


    const status =
        document
            .getElementById(
                "managementTaskStatus"
            )
            .value;


    const startDate =
        document
            .getElementById(
                "managementTaskStartDate"
            )
            .value;


    const dueDate =
        document
            .getElementById(
                "managementTaskDueDate"
            )
            .value;


    const remarks =
        document
            .getElementById(
                "managementTaskRemarks"
            )
            .value
            .trim();


    /* =========================
       VALIDATION
    ========================= */

    if(!title){

        alert(
            "Task title is required."
        );

        return;

    }


    /* =========================
       CREATE NEW TASK
    ========================= */

    if(!taskId){

        managementTasks.push({

            id:
                "mtask-" +
                Date.now() +
                "-" +
                Math.random()
                    .toString(36)
                    .substring(2,8),

            title,

            description,

            assignedTo,

            priority,

            status,

            startDate,

            dueDate,

            remarks,

            createdDate:
                managementToday(),

            completedDate:
                status === "Completed"
                ? managementToday()
                : ""

        });

    }


    /* =========================
       EDIT EXISTING TASK
    ========================= */

    else{

        const task =
            managementTasks.find(
                function(item){

                    return String(item.id) ===
                           String(taskId);

                }
            );


        if(!task){

            alert(
                "Task not found."
            );

            return;

        }


        Object.assign(
            task,
            {

                title,

                description,

                assignedTo,

                priority,

                status,

                startDate,

                dueDate,

                remarks

            }
        );


        if(status === "Completed"){

            task.completedDate =
                task.completedDate ||
                managementToday();

        }
        else{

            task.completedDate = "";

        }

    }


    persistManagement();

    closeManagementTaskForm();

    currentManagementTab =
        "tasks";

    renderManagementModule();

};


/* =====================================================
   EDIT TASK
===================================================== */

window.editManagementTask = function(id){

    const task =
        managementTasks.find(
            function(item){

                return String(item.id) ===
                       String(id);

            }
        );


    if(!task){

        alert(
            "Task not found."
        );

        return;

    }


    openManagementTaskForm(
        task
    );

};

window.completeManagementTask = function(id){
    const task = managementTasks.find(t => String(t.id) === String(id));
    if(!task) return;
    task.status = "Completed";
    task.completedDate = managementToday();
    persistManagement();
    renderManagementModule();
};

window.deleteManagementTask = function(id){
    const task = managementTasks.find(t => String(t.id) === String(id));
    if(!task) return;
    if(!confirm(`Delete task "${task.title}"?`)) return;
    managementTasks = managementTasks.filter(t => String(t.id) !== String(id));
    persistManagement();
    renderManagementModule();
};

/* =====================================================
   MEETINGS / SCHEDULE
===================================================== */

function renderManagementMeetings(){
    const area = document.getElementById("managementTabContent");
    if(!area) return;

    const filter = document.getElementById("managementMeetingFilter")?.value || "All";
    let meetings = managementMeetings.slice();
    if(filter !== "All") meetings = meetings.filter(m => m.organizer === filter || (m.attendees || []).includes(filter));
    meetings.sort((a,b) => `${a.date} ${a.time || ""}`.localeCompare(`${b.date} ${b.time || ""}`));

    area.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:15px;flex-wrap:wrap;margin-bottom:20px">
            <div>
                <h2>📅 Meetings & Schedule</h2>
                <p style="color:#64748b;font-size:13px;margin-top:4px">Management meetings and scheduled appointments</p>
                <div style="margin-top:8px;font-size:12px;color:#64748b">${managementReminderStatusText()}</div>
            </div>
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                <select id="managementNotificationUser" onchange="setManagementNotificationUser(this.value)" style="min-width:220px" title="Select the manager using this ERP/browser">
                    ${managementMeetingNotificationOptions()}
                </select>
                <select id="managementMeetingFilter" onchange="renderManagementMeetings()" style="min-width:220px">
                <option value="All">All Managers</option>
                ${MANAGEMENT_USERS.map(u => `<option value="${escapeHTML(u)}" ${u === filter ? "selected" : ""}>${escapeHTML(u)}</option>`).join("")}
            </select>
        </div>

        ${meetings.length === 0 ? `
            <div class="empty"><div style="font-size:45px">📅</div><h3>No meetings scheduled</h3><p>Schedule the first management meeting.</p></div>
        ` : `
            <div style="overflow-x:auto">
                <table>
                    <thead><tr><th>Meeting</th><th>Date</th><th>Time</th><th>Organizer</th><th>Attendees</th><th>Location</th><th>Status</th><th>Actions</th></tr></thead>
                    <tbody>
                        ${meetings.map(m => `<tr>
                            <td class="${managementMeetingReminderClass(m)}">
                                <strong>${escapeHTML(m.title || "-")}</strong>
                                ${m.agenda ? `<div style="margin-top:4px;color:#64748b;font-size:13px">${escapeHTML(m.agenda)}</div>` : ""}
                                ${managementMeetingReminderBadge(m)}
                            </td>
                            <td>${managementDate(m.date)}</td>
                            <td>${escapeHTML(m.time || "-")}</td>
                            <td>${escapeHTML(m.organizer || "-")}</td>
                            <td>${(m.attendees || []).map(a => escapeHTML(a)).join("<br>")}</td>
                            <td>${escapeHTML(m.location || "-")}</td>
                            <td>${managementMeetingBadge(m.status)}</td>
                            <td><div class="actions">
                                <button class="action-btn" onclick="editManagementMeeting('${m.id}')">Edit</button>
                                ${m.status === "Scheduled" ? `<button class="action-btn" onclick="completeManagementMeeting('${m.id}')">Complete</button>` : ""}
                                <button class="action-btn" onclick="deleteManagementMeeting('${m.id}')">Delete</button>
                            </div></td>
                        </tr>`).join("")}
                    </tbody>
                </table>
            </div>
        `}
    `;
}

function managementMeetingInputList(defaultValue){
    return prompt(
        "Attendees:\n\n1 = Anass Shoufi (GM)\n2 = Wael Mansour (MD)\n3 = Karim Mansour (OM)\n\nEnter numbers separated by commas:",
        defaultValue || "1,2,3"
    );
}

function managementMeetingPeople(input){
    const map = {"1":MANAGEMENT_USERS[0],"2":MANAGEMENT_USERS[1],"3":MANAGEMENT_USERS[2]};
    return String(input || "").split(",").map(v => map[v.trim()]).filter((v,i,a) => v && a.indexOf(v) === i);
}
function managementMeetingAttendeesCheckboxes(selectedAttendees = []){

    return `
        <div style="
            border:1px solid #d1d5db;
            border-radius:8px;
            padding:12px;
            background:#f8fafc;
        ">

            ${MANAGEMENT_USERS.map(function(user){

                const checked =
                    selectedAttendees.includes(user)
                        ? "checked"
                        : "";

                return `
                    <label style="
                        display:flex;
                        align-items:center;
                        gap:10px;
                        padding:8px 5px;
                        cursor:pointer;
                        font-weight:600;
                    ">

                        <input
                            type="checkbox"
                            name="managementMeetingAttendee"
                            value="${escapeHTML(user)}"
                            ${checked}
                            style="
                                width:18px;
                                height:18px;
                                cursor:pointer;
                            "
                        >

                        <span>
                            ${escapeHTML(user)}
                        </span>

                    </label>
                `;

            }).join("")}

        </div>
    `;
}
/* =====================================================
   MANAGEMENT MEETING FORM
===================================================== */

function managementMeetingAttendeeOptions(selectedAttendees = []){

    return MANAGEMENT_USERS.map(function(user){

        const selected =
            selectedAttendees.includes(user)
                ? "selected"
                : "";

        return `
            <option value="${escapeHTML(user)}" ${selected}>
                ${escapeHTML(user)}
            </option>
        `;

    }).join("");
}


/* =====================================================
   OPEN MEETING FORM
===================================================== */

function openManagementMeetingForm(meeting = null){

    const isEdit = !!meeting;

    const modal =
        document.createElement("div");

    modal.id =
        "managementMeetingModal";

    modal.className =
        "modal-overlay";

    modal.style.display =
        "flex";


    modal.innerHTML = `

        <div
            class="modal"
            style="
                max-width:850px;
                width:95%;
            "
        >

            <div class="modal-header">

                <h2>
                    ${
                        isEdit
                        ? "✏️ Edit Management Meeting"
                        : "📅 Schedule Management Meeting"
                    }
                </h2>

                <button
                    class="close"
                    type="button"
                    onclick="closeManagementMeetingForm()"
                >
                    ×
                </button>

            </div>


            <form
                onsubmit="
                    saveManagementMeetingForm(
                        event,
                        ${isEdit ? `'${meeting.id}'` : "null"}
                    )
                "
            >

                <div class="modal-body">

                    <div class="form-grid">


                        <!-- MEETING TITLE -->

                        <div class="form-group full">

                            <label>
                                Meeting Title *
                            </label>

                            <input
                                id="managementMeetingTitle"
                                type="text"
                                required
                                value="${escapeHTML(
                                    meeting?.title || ""
                                )}"
                                placeholder="Enter meeting title"
                            >

                        </div>


                        <!-- DATE -->

                        <div class="form-group">

                            <label>
                                Meeting Date *
                            </label>

                            <input
                                id="managementMeetingDate"
                                type="date"
                                required
                                value="${escapeHTML(
                                    meeting?.date ||
                                    managementToday()
                                )}"
                            >

                        </div>


                        <!-- TIME -->

                        <div class="form-group">

                            <label>
                                Meeting Time *
                            </label>

                            <input
                                id="managementMeetingTime"
                                type="time"
                                required
                                value="${escapeHTML(
                                    meeting?.time ||
                                    "09:00"
                                )}"
                            >

                        </div>


                        <!-- ORGANIZER -->

                        <div class="form-group">

                            <label>
                                Organizer *
                            </label>

                            <select
                                id="managementMeetingOrganizer"
                                required
                            >

                                ${managementMeetingAttendeeOptions(
                                    meeting?.organizer
                                    ? [meeting.organizer]
                                    : [MANAGEMENT_USERS[0]]
                                )}

                            </select>

                        </div>


                        <!-- ATTENDEES -->

                       <div class="form-group">

    <label>
        Attendees *
    </label>

    <div
        id="managementAttendeesDropdown"
        style="
            position:relative;
            width:100%;
        "
    >

        <button
            type="button"
            id="managementAttendeesButton"
            onclick="toggleManagementAttendeesDropdown()"
            style="
                width:100%;
                min-height:42px;
                padding:10px 12px;
                border:1px solid #d1d5db;
                border-radius:7px;
                background:#ffffff;
                color:#334155;
                text-align:left;
                cursor:pointer;
                font-size:13px;
                display:flex;
                align-items:center;
                justify-content:space-between;
            "
        >

            <span id="managementAttendeesSelectedText">
                Select attendees
            </span>

            <span>
                ▾
            </span>

        </button>


        <div
            id="managementAttendeesOptions"
            style="
                display:none;
                position:absolute;
                z-index:9999;
                top:100%;
                left:0;
                right:0;
                margin-top:4px;
                background:#ffffff;
                border:1px solid #d1d5db;
                border-radius:7px;
                box-shadow:0 8px 20px rgba(0,0,0,0.12);
                padding:6px;
            "
        >

            ${MANAGEMENT_USERS.map(function(user){

                const checked =
                    (meeting?.attendees || [])
                    .includes(user)
                    ? "checked"
                    : "";

                return `

                    <label
                        style="
                            display:flex;
                            align-items:center;
                            gap:10px;
                            padding:10px 8px;
                            border-radius:6px;
                            cursor:pointer;
                            font-size:13px;
                            font-weight:600;
                        "
                        onmouseover="
                            this.style.background='#f1f5f9'
                        "
                        onmouseout="
                            this.style.background='transparent'
                        "
                    >

                        <input
                            type="checkbox"
                            class="management-attendee-checkbox"
                            value="${escapeHTML(user)}"
                            ${checked}
                            onchange="updateManagementAttendeesText()"
                            style="
                                width:17px;
                                height:17px;
                                cursor:pointer;
                            "
                        >

                        <span>
                            ${escapeHTML(user)}
                        </span>

                    </label>

                `;

            }).join("")}

        </div>

    </div>

</div>

                        <!-- LOCATION -->

                        <div class="form-group full">

                            <label>
                                Location / Meeting Link
                            </label>

                            <input
                                id="managementMeetingLocation"
                                type="text"
                                value="${escapeHTML(
                                    meeting?.location || ""
                                )}"
                                placeholder="Meeting room or meeting link"
                            >

                        </div>


                        <!-- AGENDA -->

                        <div class="form-group full">

                            <label>
                                Agenda
                            </label>

                            <textarea
                                id="managementMeetingAgenda"
                                rows="4"
                                placeholder="Meeting agenda..."
                            >${escapeHTML(
                                meeting?.agenda || ""
                            )}</textarea>

                        </div>


                        <!-- STATUS -->

                        <div class="form-group">

                            <label>
                                Status
                            </label>

                            <select
                                id="managementMeetingStatus"
                            >

                                <option
                                    value="Scheduled"
                                    ${
                                        !meeting ||
                                        meeting.status === "Scheduled"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    Scheduled
                                </option>

                                <option
                                    value="Completed"
                                    ${
                                        meeting?.status === "Completed"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    Completed
                                </option>

                                <option
                                    value="Cancelled"
                                    ${
                                        meeting?.status === "Cancelled"
                                        ? "selected"
                                        : ""
                                    }
                                >
                                    Cancelled
                                </option>

                            </select>

                        </div>


                        <!-- REMARKS -->

                        <div class="form-group full">

                            <label>
                                Remarks
                            </label>

                            <textarea
                                id="managementMeetingRemarks"
                                rows="3"
                                placeholder="Additional remarks..."
                            >${escapeHTML(
                                meeting?.remarks || ""
                            )}</textarea>

                        </div>

                    </div>

                </div>


                <div class="modal-footer">

                    <button
                        type="button"
                        class="btn btn-secondary"
                        onclick="closeManagementMeetingForm()"
                    >
                        Cancel
                    </button>

                    <button
                        type="submit"
                        class="btn btn-primary"
                    >
                        ${
                            isEdit
                            ? "Save Changes"
                            : "Schedule Meeting"
                        }
                    </button>

                </div>

            </form>

        </div>

    `;


    document.body.appendChild(modal);
    updateManagementAttendeesText();


    modal.addEventListener(
        "click",
        function(event){

            if(event.target === modal){

                closeManagementMeetingForm();

            }

        }
    );

}


/* =====================================================
   CLOSE MEETING FORM
===================================================== */

window.closeManagementMeetingForm = function(){

    const modal =
        document.getElementById(
            "managementMeetingModal"
        );

    if(modal){

        modal.remove();

    }

};


/* =====================================================
   CREATE MEETING
===================================================== */

window.createManagementMeeting = function(){

    openManagementMeetingForm();

};
        /* =====================================================
   ATTENDEES DROPDOWN
===================================================== */

window.toggleManagementAttendeesDropdown = function(){

    const dropdown =
        document.getElementById(
            "managementAttendeesOptions"
        );

    if(!dropdown) return;

    dropdown.style.display =
        dropdown.style.display === "none"
            ? "block"
            : "none";

};


/* =====================================================
   UPDATE SELECTED ATTENDEES TEXT
===================================================== */

window.updateManagementAttendeesText = function(){

    const checkboxes =
        document.querySelectorAll(
            ".management-attendee-checkbox:checked"
        );

    const selected =
        Array.from(checkboxes).map(function(cb){

            return cb.value;

        });


    const text =
        document.getElementById(
            "managementAttendeesSelectedText"
        );

    if(!text) return;


    if(selected.length === 0){

        text.textContent =
            "Select attendees";

        text.style.color =
            "#94a3b8";

        return;

    }


    if(selected.length === 1){

        text.textContent =
            selected[0];

    }
    else{

        text.textContent =
            selected.length +
            " Attendees Selected";

    }

    text.style.color =
        "#334155";

};


/* =====================================================
   GET SELECTED ATTENDEES
===================================================== */

function getManagementSelectedAttendees(){

    return Array.from(
        document.querySelectorAll(
            ".management-attendee-checkbox:checked"
        )
    ).map(function(cb){

        return cb.value;

    });

}


/* =====================================================
   SAVE MEETING
===================================================== */

window.saveManagementMeetingForm = function(
    event,
    meetingId
){

    event.preventDefault();


    const title =
        document
            .getElementById(
                "managementMeetingTitle"
            )
            .value
            .trim();


    const date =
        document
            .getElementById(
                "managementMeetingDate"
            )
            .value;


    const time =
        document
            .getElementById(
                "managementMeetingTime"
            )
            .value;


    const organizer =
        document
            .getElementById(
                "managementMeetingOrganizer"
            )
            .value;


   const attendees =
    getManagementSelectedAttendees();


    const location =
        document
            .getElementById(
                "managementMeetingLocation"
            )
            .value
            .trim();


    const agenda =
        document
            .getElementById(
                "managementMeetingAgenda"
            )
            .value
            .trim();


    const status =
        document
            .getElementById(
                "managementMeetingStatus"
            )
            .value;


    const remarks =
        document
            .getElementById(
                "managementMeetingRemarks"
            )
            .value
            .trim();


    /* =========================
       VALIDATION
    ========================= */

    if(!title){

        alert(
            "Meeting title is required."
        );

        return;

    }


    if(!date){

        alert(
            "Meeting date is required."
        );

        return;

    }


    if(!time){

        alert(
            "Meeting time is required."
        );

        return;

    }


    if(!attendees.length){

        alert(
            "Please select at least one attendee."
        );

        return;

    }


    /* =========================
       NEW MEETING
    ========================= */

    if(!meetingId){

        managementMeetings.push({

            id:
                "meeting-" +
                Date.now() +
                "-" +
                Math.random()
                    .toString(36)
                    .substring(2,8),

            title,

            date,

            time,

            organizer,

            attendees,

            location,

            agenda,

            status,

            remarks,

            createdDate:
                managementToday(),

            notification24SentAt:
                "",

            notification2SentAt:
                ""

        });

    }


    /* =========================
       EDIT EXISTING MEETING
    ========================= */

    else{

        const meeting =
            managementMeetings.find(
                function(item){

                    return String(item.id) ===
                           String(meetingId);

                }
            );


        if(!meeting){

            alert(
                "Meeting not found."
            );

            return;

        }


        const oldDate =
            meeting.date;

        const oldTime =
            meeting.time;

        const oldStatus =
            meeting.status;


        Object.assign(
            meeting,
            {

                title,

                date,

                time,

                organizer,

                attendees,

                location,

                agenda,

                status,

                remarks

            }
        );


        /*
           RESET NOTIFICATIONS
           IF DATE OR TIME CHANGED
        */

        if(
            oldDate !== date ||
            oldTime !== time
        ){

            meeting.notification24SentAt =
                "";

            meeting.notification2SentAt =
                "";

        }


        /*
           RESET NOTIFICATIONS
           IF CANCELLED/COMPLETED
           BECOMES SCHEDULED
        */

        if(
            oldStatus !== "Scheduled" &&
            status === "Scheduled"
        ){

            meeting.notification24SentAt =
                "";

            meeting.notification2SentAt =
                "";

        }

    }


    persistManagement();

    closeManagementMeetingForm();

    currentManagementTab =
        "meetings";

    renderManagementModule();

};


/* =====================================================
   EDIT MEETING
===================================================== */

window.editManagementMeeting = function(id){

    const meeting =
        managementMeetings.find(
            function(item){

                return String(item.id) ===
                       String(id);

            }
        );


    if(!meeting){

        alert(
            "Meeting not found."
        );

        return;

    }


    openManagementMeetingForm(
        meeting
    );

};

window.completeManagementMeeting = function(id){
    const meeting = managementMeetings.find(m => String(m.id) === String(id));
    if(!meeting) return;
    meeting.status = "Completed";
    persistManagement();
    renderManagementModule();
};

window.deleteManagementMeeting = function(id){
    const meeting = managementMeetings.find(m => String(m.id) === String(id));
    if(!meeting) return;
    if(!confirm(`Delete meeting "${meeting.title}"?`)) return;
    managementMeetings = managementMeetings.filter(m => String(m.id) !== String(id));
    persistManagement();
    renderManagementModule();
};

window.getUpcomingManagementMeetings = function(){
    return managementMeetings.filter(m => m.status === "Scheduled" && m.date >= managementToday()).sort((a,b) => `${a.date} ${a.time || ""}`.localeCompare(`${b.date} ${b.time || ""}`));
};

(function(){
    if(document.getElementById("managementMeetingReminderStyle")) return;
    const style = document.createElement("style");
    style.id = "managementMeetingReminderStyle";
    style.innerHTML = `
        .management-meeting-reminder{
            margin-top:8px;
            padding:8px 10px;
            border-radius:6px;
            background:#fef2f2;
            border:1px solid #fecaca;
            color:#b91c1c;
            font-weight:800;
            font-size:12px;
            line-height:1.4;
        }
        .management-meeting-reminder-active{
            background:#fffafa;
        }
        .management-main-meeting-alert{
            margin:0 0 20px 0;
            padding:14px 16px;
            border-left:5px solid #dc2626;
            background:#fef2f2;
            border-top:1px solid #fecaca;
            border-right:1px solid #fecaca;
            border-bottom:1px solid #fecaca;
            border-radius:8px;
            color:#991b1b;
        }
        .management-main-meeting-alert-title{
            font-weight:900;
            font-size:14px;
            margin-bottom:7px;
        }
        .management-main-meeting-alert-row{
            padding:7px 0;
            border-top:1px solid #fee2e2;
            font-size:13px;
        }
        .management-main-meeting-alert-row span{
            display:block;
            margin-top:3px;
            font-weight:700;
        }
    `;
    document.head.appendChild(style);
})();

startManagementMeetingReminderWatcher();

(function(){
    if(document.getElementById("managementTasksResponsiveStyle")) return;
    const style = document.createElement("style");
    style.id = "managementTasksResponsiveStyle";
    style.innerHTML = `
        @media(max-width:1150px){#pageContent .management-kpi-grid{grid-template-columns:repeat(3,1fr)!important}}
        @media(max-width:700px){#pageContent .management-kpi-grid{grid-template-columns:repeat(2,1fr)!important}}
        @media(max-width:480px){#pageContent .management-kpi-grid{grid-template-columns:1fr!important}}
    `;
    document.head.appendChild(style);
})();

