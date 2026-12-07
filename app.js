(() => {
  'use strict';

  const STORAGE_KEY = 'debt_note_pwa_v1';

  // State schema:
  // {
  //   people: [
  //     {
  //       id: string,
  //       name: string,
  //       createdAt: number,
  //       notes: [
  //         { id: string, type: 'lent' | 'borrowed', amount: number, reason: string, date: 'YYYY-MM-DD', createdAt: number }
  //       ]
  //     }
  //   ]
  // }
  let state = loadState();
  let activePersonId = null;
  let lastViewedPersonId = null;
  let currentFilter = 'all';
  let searchQuery = '';
  let selectedNoteType = 'lent'; // 'lent' = They borrow me (Green), 'borrowed' = I borrow (Red)
  let pendingConfirmAction = null;

  // DOM Elements
  const screenPeople = document.getElementById('screen-people');
  const screenDetail = document.getElementById('screen-detail');

  const elTotalReceivable = document.getElementById('total-receivable');
  const elTotalPayable = document.getElementById('total-payable');
  const elTotalNet = document.getElementById('total-net');
  const elNetBanner = document.getElementById('net-banner');

  const elPeopleList = document.getElementById('people-list');
  const elPeopleEmpty = document.getElementById('people-empty');
  const elSearchInput = document.getElementById('search-people');
  const filterButtons = document.querySelectorAll('.filter-pills .pill');

  // Detail Screen Elements
  const elDetailAvatar = document.getElementById('detail-avatar');
  const elDetailName = document.getElementById('detail-name');
  const elDetailStatusLabel = document.getElementById('detail-status-label');
  const elDetailFinalBox = document.getElementById('detail-final-box');
  const elDetailFinalCaption = document.getElementById('detail-final-caption');
  const elDetailFinalAmount = document.getElementById('detail-final-amount');
  const elDetailLentSum = document.getElementById('detail-lent-sum');
  const elDetailBorrowedSum = document.getElementById('detail-borrowed-sum');
  const elDetailNoteCount = document.getElementById('detail-note-count');
  const elNotesList = document.getElementById('notes-list');
  const elNotesEmpty = document.getElementById('notes-empty');

  // Note Modal Elements
  const modalNote = document.getElementById('modal-note');
  const modalNoteTitle = document.getElementById('modal-note-title');
  const formNote = document.getElementById('form-note');
  const inputEditId = document.getElementById('note-edit-id');
  const personFieldGroup = document.getElementById('person-field-group');
  const inputPersonName = document.getElementById('input-person-name');
  const datalistPeople = document.getElementById('existing-people-datalist');
  const quickPersonChips = document.getElementById('quick-person-chips');
  const btnTypeLent = document.getElementById('type-lent');
  const btnTypeBorrowed = document.getElementById('type-borrowed');
  const amountInputWrap = document.getElementById('amount-input-wrap');
  const amountSign = document.getElementById('amount-sign');
  const inputAmount = document.getElementById('input-amount');
  const inputReason = document.getElementById('input-reason');
  const inputDate = document.getElementById('input-date');
  const formNoteError = document.getElementById('form-note-error');
  const btnSaveNote = document.getElementById('btn-save-note');

  // Person Modal Elements
  const modalPerson = document.getElementById('modal-person');
  const formPerson = document.getElementById('form-person');
  const inputNewPerson = document.getElementById('input-new-person');
  const formPersonError = document.getElementById('form-person-error');

  // Confirm Popup Elements
  const modalConfirm = document.getElementById('modal-confirm');
  const confirmTitle = document.getElementById('confirm-title');
  const confirmMessage = document.getElementById('confirm-message');
  const confirmPreview = document.getElementById('confirm-preview');

  // Info Modal Elements
  const modalInfo = document.getElementById('modal-info');
  const infoTitle = document.getElementById('info-title');
  const infoBody = document.getElementById('info-body');
  const fileImportInput = document.getElementById('file-import-input');

  // ================= UTILITIES =================
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function todayISO() {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { people: [] };
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.people)) return { people: [] };
      return parsed;
    } catch {
      return { people: [] };
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function formatNumber(num) {
    const abs = Math.abs(num);
    const hasDecimals = Math.round(abs * 100) % 100 !== 0;
    return abs.toLocaleString('en-US', {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2
    });
  }

  function formatSigned(num) {
    if (num > 0) return `+${formatNumber(num)}`;
    if (num < 0) return `-${formatNumber(num)}`;
    return '0';
  }

  function formatDateDisplay(isoStr) {
    if (!isoStr) return '';
    const parts = isoStr.split('-');
    if (parts.length !== 3) return isoStr;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  function getInitials(name) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function computePersonTotals(person) {
    let lent = 0;     // Green: other borrowed from me (+)
    let borrowed = 0; // Red: I borrowed from them (-)
    for (const note of person.notes) {
      const amt = Number(note.amount) || 0;
      if (note.type === 'lent') lent += amt;
      else borrowed += amt;
    }
    const net = Math.round((lent - borrowed) * 100) / 100;
    return { lent, borrowed, net };
  }

  function parseFormattedAmount(raw) {
    if (!raw) return NaN;
    const cleaned = String(raw).replace(/,/g, '').trim();
    if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return NaN;
    return parseFloat(cleaned);
  }

  function formatAmountInputLive(value) {
    const cleaned = value.replace(/[^0-9.]/g, '');
    const firstDot = cleaned.indexOf('.');
    let intPart = firstDot === -1 ? cleaned : cleaned.slice(0, firstDot);
    const decPart = firstDot === -1 ? null : cleaned.slice(firstDot + 1).replace(/\./g, '').slice(0, 2);

    intPart = intPart.replace(/^0+(?=\d)/, '');
    const formattedInt = intPart ? Number(intPart).toLocaleString('en-US') : '';
    return decPart !== null ? `${formattedInt || '0'}.${decPart}` : formattedInt;
  }

  // ================= RENDER SCREEN 1: PEOPLE LIST =================
  function renderPeopleScreen() {
    let totalReceivable = 0; // sum of positive final balances (others pay me)
    let totalPayable = 0;    // sum of negative final balances (I pay others)

    const enriched = state.people.map((person) => {
      const totals = computePersonTotals(person);
      if (totals.net > 0) totalReceivable += totals.net;
      else if (totals.net < 0) totalPayable += Math.abs(totals.net);
      return { person, totals };
    });

    const overallNet = Math.round((totalReceivable - totalPayable) * 100) / 100;

    elTotalReceivable.textContent = `+${formatNumber(totalReceivable)}`;
    elTotalPayable.textContent = `-${formatNumber(totalPayable)}`;
    elTotalNet.textContent = formatSigned(overallNet);

    elNetBanner.className = 'net-banner ' + (overallNet > 0 ? 'green' : overallNet < 0 ? 'red' : 'neutral');

    // Filter & search
    const q = searchQuery.trim().toLowerCase();
    const filtered = enriched.filter(({ person, totals }) => {
      if (q && !person.name.toLowerCase().includes(q)) return false;
      if (currentFilter === 'green' && totals.net <= 0) return false;
      if (currentFilter === 'red' && totals.net >= 0) return false;
      return true;
    });

    // Sort by most recent note / creation
    filtered.sort((a, b) => {
      const lastA = a.person.notes.length ? Math.max(...a.person.notes.map(n => n.createdAt || 0)) : (a.person.createdAt || 0);
      const lastB = b.person.notes.length ? Math.max(...b.person.notes.map(n => n.createdAt || 0)) : (b.person.createdAt || 0);
      return lastB - lastA;
    });

    elPeopleList.innerHTML = '';

    if (filtered.length === 0) {
      elPeopleEmpty.classList.remove('hidden');
      const h2 = elPeopleEmpty.querySelector('h2');
      const p = elPeopleEmpty.querySelector('p');
      if (state.people.length === 0) {
        h2.textContent = 'No debt notes yet';
        p.textContent = 'Add a person or record a borrow. Green means they borrowed from you; red means you borrowed from them.';
      } else {
        h2.textContent = 'No matching people';
        p.textContent = 'Try clearing your search or changing the filter above.';
      }
      return;
    }

    elPeopleEmpty.classList.add('hidden');

    for (const { person, totals } of filtered) {
      const colorClass = totals.net > 0 ? 'green' : totals.net < 0 ? 'red' : 'neutral';
      const balanceLabel = totals.net > 0 ? 'Pays You' : totals.net < 0 ? 'You Pay' : 'Settled';
      const noteCountText = `${person.notes.length} ${person.notes.length === 1 ? 'note' : 'notes'}`;

      const card = document.createElement('div');
      card.className = `person-card ${colorClass}`;
      card.dataset.personId = person.id;
      card.setAttribute('role', 'listitem');
      card.innerHTML = `
        <div class="avatar ${colorClass}">${escapeHTML(getInitials(person.name))}</div>
        <div class="person-info">
          <div class="person-name">${escapeHTML(person.name)}</div>
          <div class="person-meta">${noteCountText}</div>
        </div>
        <div class="person-balance ${colorClass}">
          <span class="balance-tag">${balanceLabel}</span>
          <strong class="balance-amount">${formatSigned(totals.net)}</strong>
        </div>
        <button class="done-btn" type="button" title="Mark done &amp; remove ${escapeHTML(person.name)}" aria-label="Mark ${escapeHTML(person.name)} done">
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </button>
      `;

      // Click person card -> open Screen 2 (Detail)
      card.addEventListener('click', (e) => {
        if (e.target.closest('.done-btn')) return;
        openPersonDetail(person.id);
      });

      // Click Mark Done icon -> confirm popup to remove person
      const doneBtn = card.querySelector('.done-btn');
      doneBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        promptMarkPersonDone(person);
      });

      elPeopleList.appendChild(card);
    }
  }

  // ================= RENDER SCREEN 2: PERSON DETAIL =================
  function openPersonDetail(personId, { pushHistory = true } = {}) {
    const exists = state.people.some(p => p.id === personId);
    if (!exists) {
      showPeopleScreen();
      return;
    }
    activePersonId = personId;
    lastViewedPersonId = personId;
    renderDetailScreen();
    screenPeople.classList.remove('active', 'anim-back', 'anim-forward');
    screenDetail.classList.remove('anim-back', 'anim-forward');
    void screenDetail.offsetWidth;
    screenDetail.classList.add('active', 'anim-forward');

    if (pushHistory && (!history.state || history.state.personId !== personId)) {
      history.pushState({ screen: 'detail', personId }, '', `#person-${personId}`);
    }
  }

  function showPeopleScreen() {
    activePersonId = null;
    screenDetail.classList.remove('active', 'anim-back', 'anim-forward');
    screenPeople.classList.remove('anim-back', 'anim-forward');
    void screenPeople.offsetWidth;
    screenPeople.classList.add('active', 'anim-back');
    renderPeopleScreen();
  }

  function goBackToPeople() {
    if (history.state && history.state.screen === 'detail') {
      history.back();
    } else {
      showPeopleScreen();
    }
  }

  function renderDetailScreen() {
    const person = state.people.find(p => p.id === activePersonId);
    if (!person) {
      goBackToPeople();
      return;
    }

    const totals = computePersonTotals(person);
    const colorClass = totals.net > 0 ? 'green' : totals.net < 0 ? 'red' : 'neutral';

    elDetailAvatar.className = `avatar large ${colorClass}`;
    elDetailAvatar.textContent = getInitials(person.name);
    elDetailName.textContent = person.name;

    elDetailStatusLabel.className = `status-badge ${colorClass}`;
    if (totals.net > 0) {
      elDetailStatusLabel.textContent = `${person.name} pays you`;
      elDetailFinalCaption.textContent = 'Final Money For You';
    } else if (totals.net < 0) {
      elDetailStatusLabel.textContent = `You pay ${person.name}`;
      elDetailFinalCaption.textContent = 'Final Money To Pay';
    } else {
      elDetailStatusLabel.textContent = 'All Settled';
      elDetailFinalCaption.textContent = 'Final Balance';
    }

    elDetailFinalBox.className = `detail-final-box ${colorClass}`;
    elDetailFinalAmount.textContent = formatSigned(totals.net);

    elDetailLentSum.textContent = `+${formatNumber(totals.lent)}`;
    elDetailBorrowedSum.textContent = `-${formatNumber(totals.borrowed)}`;
    elDetailNoteCount.textContent = `${person.notes.length} ${person.notes.length === 1 ? 'note' : 'notes'}`;

    elNotesList.innerHTML = '';

    if (person.notes.length === 0) {
      elNotesEmpty.classList.remove('hidden');
      return;
    }

    elNotesEmpty.classList.add('hidden');

    // Sort notes by date desc, then createdAt desc
    const sortedNotes = [...person.notes].sort((a, b) => {
      if (a.date !== b.date) return (b.date || '').localeCompare(a.date || '');
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    for (const note of sortedNotes) {
      const isLent = note.type === 'lent';
      const cClass = isLent ? 'green' : 'red';
      const badgeLabel = isLent ? 'They Borrowed' : 'I Borrowed';
      const signedAmt = isLent ? `+${formatNumber(note.amount)}` : `-${formatNumber(note.amount)}`;
      const hasReason = Boolean(note.reason && note.reason.trim());
      const reasonHTML = hasReason ? escapeHTML(note.reason) : 'No note';

      const item = document.createElement('div');
      item.className = `note-card ${cClass}`;
      item.setAttribute('role', 'listitem');
      item.innerHTML = `
        <div class="note-body" title="Tap to edit note">
          <div class="note-top-row">
            <span class="note-badge ${cClass}">${badgeLabel}</span>
            <span class="note-date">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
              </svg>
              ${escapeHTML(formatDateDisplay(note.date))}
            </span>
          </div>
          <div class="note-reason ${hasReason ? '' : 'empty'}">${reasonHTML}</div>
        </div>
        <div class="note-right">
          <strong class="note-amount ${cClass}">${signedAmt}</strong>
          <button class="done-btn" type="button" title="Mark done &amp; remove" aria-label="Mark borrow note done">
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
          </button>
        </div>
      `;

      // Tap note body -> edit note
      item.querySelector('.note-body').addEventListener('click', () => {
        openNoteModal({ personId: person.id, editNote: note });
      });

      // Tap Mark Done icon -> confirm popup -> remove note
      item.querySelector('.done-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        promptMarkNoteDone(person, note);
      });

      elNotesList.appendChild(item);
    }
  }

  // ================= CONFIRMATION POPUP LOGIC =================
  function openConfirmPopup({ title, message, previewHTML, confirmText = 'Mark Done', onConfirm }) {
    confirmTitle.textContent = title;
    confirmMessage.textContent = message;
    confirmPreview.innerHTML = previewHTML;
    document.getElementById('btn-confirm-ok').textContent = confirmText;
    pendingConfirmAction = onConfirm;
    modalConfirm.classList.remove('hidden');
  }

  function closeConfirmPopup() {
    modalConfirm.classList.add('hidden');
    pendingConfirmAction = null;
  }

  function promptMarkNoteDone(person, note) {
    const isLent = note.type === 'lent';
    const cClass = isLent ? 'green' : 'red';
    const signAmt = isLent ? `+${formatNumber(note.amount)}` : `-${formatNumber(note.amount)}`;
    const dirText = isLent ? `${escapeHTML(person.name)} borrowed` : 'You borrowed';
    const hasReason = Boolean(note.reason && note.reason.trim());
    const reasonPrefix = hasReason ? `"${escapeHTML(note.reason)}" &bull; ` : '';

    openConfirmPopup({
      title: 'Mark Borrow as Done?',
      message: 'This borrow note will be marked done and removed from the list.',
      previewHTML: `
        <div>${dirText}: <span class="${cClass}">${signAmt}</span></div>
        <div style="font-weight:600; color:#475569; margin-top:3px;">${reasonPrefix}${escapeHTML(formatDateDisplay(note.date))}</div>
      `,
      confirmText: 'Mark Done',
      onConfirm: () => {
        person.notes = person.notes.filter(n => n.id !== note.id);
        saveState();
        renderDetailScreen();
        renderPeopleScreen();
      }
    });
  }

  function promptMarkPersonDone(person) {
    const totals = computePersonTotals(person);
    const cClass = totals.net > 0 ? 'green' : totals.net < 0 ? 'red' : '';
    const count = person.notes.length;

    openConfirmPopup({
      title: 'Mark Person as Done?',
      message: `This will settle and remove ${person.name} along with ${count} borrow ${count === 1 ? 'note' : 'notes'}.`,
      previewHTML: `
        <div>${escapeHTML(person.name)}</div>
        <div class="${cClass}" style="margin-top:3px;">Final Balance: ${formatSigned(totals.net)}</div>
      `,
      confirmText: 'Mark Done',
      onConfirm: () => {
        state.people = state.people.filter(p => p.id !== person.id);
        if (lastViewedPersonId === person.id) {
          lastViewedPersonId = null;
        }
        saveState();
        if (activePersonId === person.id) {
          goBackToPeople();
        } else {
          renderPeopleScreen();
        }
      }
    });
  }

  // ================= ADD / EDIT BORROW NOTE MODAL =================
  function setNoteTypeUI(type) {
    selectedNoteType = type;
    const isLent = type === 'lent';
    btnTypeLent.classList.toggle('active', isLent);
    btnTypeBorrowed.classList.toggle('active', !isLent);

    amountInputWrap.className = `amount-wrap ${isLent ? 'green' : 'red'}`;
    amountSign.textContent = isLent ? '+' : '-';
    btnSaveNote.className = `btn ${isLent ? 'btn-save-green' : 'btn-save-red'}`;
  }

  function populatePeopleSuggestions() {
    datalistPeople.innerHTML = '';
    quickPersonChips.innerHTML = '';

    for (const p of state.people.slice(0, 6)) {
      const opt = document.createElement('option');
      opt.value = p.name;
      datalistPeople.appendChild(opt);

      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'person-chip';
      chip.textContent = p.name;
      chip.addEventListener('click', () => {
        inputPersonName.value = p.name;
        inputAmount.focus();
      });
      quickPersonChips.appendChild(chip);
    }
  }

  function openNoteModal({ personId = null, editNote = null } = {}) {
    formNoteError.classList.add('hidden');
    inputEditId.value = editNote ? editNote.id : '';

    if (personId) {
      const person = state.people.find(p => p.id === personId);
      personFieldGroup.classList.add('hidden');
      inputPersonName.value = person ? person.name : '';
      modalNoteTitle.textContent = editNote ? 'Edit Borrow Note' : `Add Note for ${person ? person.name : ''}`;
    } else {
      personFieldGroup.classList.remove('hidden');
      inputPersonName.value = '';
      populatePeopleSuggestions();
      modalNoteTitle.textContent = 'New Borrow Note';
    }

    if (editNote) {
      setNoteTypeUI(editNote.type);
      inputAmount.value = formatNumber(editNote.amount);
      inputReason.value = editNote.reason;
      inputDate.value = editNote.date || todayISO();
      btnSaveNote.textContent = 'Update Note';
    } else {
      setNoteTypeUI('lent');
      inputAmount.value = '';
      inputReason.value = '';
      inputDate.value = todayISO();
      btnSaveNote.textContent = 'Save Note';
    }

    modalNote.classList.remove('hidden');
    setTimeout(() => {
      if (!personId) inputPersonName.focus();
      else inputAmount.focus();
    }, 60);
  }

  function closeNoteModal() {
    modalNote.classList.add('hidden');
  }

  function findOrCreatePersonByName(rawName) {
    const trimmed = rawName.trim();
    const existing = state.people.find(p => p.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) return existing;
    const created = {
      id: uid(),
      name: trimmed,
      createdAt: Date.now(),
      notes: []
    };
    state.people.unshift(created);
    return created;
  }

  // ================= ADD PERSON ONLY MODAL =================
  function openPersonModal() {
    formPersonError.classList.add('hidden');
    inputNewPerson.value = '';
    modalPerson.classList.remove('hidden');
    setTimeout(() => inputNewPerson.focus(), 60);
  }

  function closePersonModal() {
    modalPerson.classList.add('hidden');
  }

  // ================= INSTALL HELP & BACKUP MODAL =================
  function openInstallGuide() {
    infoTitle.textContent = 'Use on iPhone (Free)';
    infoBody.innerHTML = `
      <p>Install <strong>Debt Note</strong> onto your iPhone Home Screen so it works full-screen and offline like a native iOS app:</p>
      <div class="info-step">
        <span class="step-num">1</span>
        <div>Open this app's link in <strong>Safari</strong> on your iPhone.</div>
      </div>
      <div class="info-step">
        <span class="step-num">2</span>
        <div>Tap the <strong>Share</strong> icon (square with upward arrow) at the bottom of Safari.</div>
      </div>
      <div class="info-step">
        <span class="step-num">3</span>
        <div>Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</div>
      </div>
      <p style="font-size:12.5px; color:#64748b;">All notes are saved privately on your device and work even without internet.</p>
    `;
    modalInfo.classList.remove('hidden');
  }

  function openBackupModal() {
    infoTitle.textContent = 'Backup & Restore';
    infoBody.innerHTML = `
      <p>Your debt notes are stored privately on your device. You can download a backup file anytime or restore from a saved file.</p>
      <div class="backup-actions">
        <button id="btn-export-json" class="btn btn-primary small" type="button">Export Backup</button>
        <button id="btn-import-json" class="btn btn-secondary small" type="button">Restore File</button>
      </div>
    `;
    modalInfo.classList.remove('hidden');

    document.getElementById('btn-export-json').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `debt-notes-backup-${todayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById('btn-import-json').addEventListener('click', () => {
      fileImportInput.value = '';
      fileImportInput.click();
    });
  }

  // ================= EVENT LISTENERS =================
  document.getElementById('btn-add-debt-home').addEventListener('click', () => openNoteModal());
  document.getElementById('btn-add-person-only').addEventListener('click', openPersonModal);
  document.getElementById('btn-add-note-detail').addEventListener('click', () => openNoteModal({ personId: activePersonId }));
  document.getElementById('btn-back').addEventListener('click', goBackToPeople);

  document.getElementById('btn-settle-person-detail').addEventListener('click', () => {
    const person = state.people.find(p => p.id === activePersonId);
    if (person) promptMarkPersonDone(person);
  });

  document.getElementById('btn-remove-empty-person').addEventListener('click', () => {
    const person = state.people.find(p => p.id === activePersonId);
    if (person) promptMarkPersonDone(person);
  });

  btnTypeLent.addEventListener('click', () => setNoteTypeUI('lent'));
  btnTypeBorrowed.addEventListener('click', () => setNoteTypeUI('borrowed'));

  inputAmount.addEventListener('input', () => {
    inputAmount.value = formatAmountInputLive(inputAmount.value);
  });

  document.getElementById('btn-close-note-modal').addEventListener('click', closeNoteModal);
  document.getElementById('btn-cancel-note').addEventListener('click', closeNoteModal);
  modalNote.addEventListener('click', (e) => {
    if (e.target === modalNote) closeNoteModal();
  });

  formNote.addEventListener('submit', (e) => {
    e.preventDefault();
    const personName = inputPersonName.value.trim();
    const amount = parseFormattedAmount(inputAmount.value);
    const reason = inputReason.value.trim();
    const date = inputDate.value || todayISO();

    if (!activePersonId && !personName) {
      formNoteError.textContent = 'Please enter the person name.';
      formNoteError.classList.remove('hidden');
      inputPersonName.focus();
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      formNoteError.textContent = 'Please enter an amount greater than 0.';
      formNoteError.classList.remove('hidden');
      inputAmount.focus();
      return;
    }

    const person = activePersonId
      ? state.people.find(p => p.id === activePersonId)
      : findOrCreatePersonByName(personName);

    if (!person) return;

    const editId = inputEditId.value;
    if (editId) {
      const existingNote = person.notes.find(n => n.id === editId);
      if (existingNote) {
        existingNote.type = selectedNoteType;
        existingNote.amount = amount;
        existingNote.reason = reason;
        existingNote.date = date;
      }
    } else {
      person.notes.push({
        id: uid(),
        type: selectedNoteType,
        amount,
        reason,
        date,
        createdAt: Date.now()
      });
    }

    saveState();
    closeNoteModal();

    if (activePersonId) {
      renderDetailScreen();
    } else {
      renderPeopleScreen();
    }
  });

  document.getElementById('btn-close-person-modal').addEventListener('click', closePersonModal);
  document.getElementById('btn-cancel-person').addEventListener('click', closePersonModal);
  modalPerson.addEventListener('click', (e) => {
    if (e.target === modalPerson) closePersonModal();
  });

  formPerson.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = inputNewPerson.value.trim();
    if (!name) {
      formPersonError.textContent = 'Please enter a name.';
      formPersonError.classList.remove('hidden');
      return;
    }
    const person = findOrCreatePersonByName(name);
    saveState();
    closePersonModal();
    openPersonDetail(person.id);
  });

  // Confirm Popup buttons
  document.getElementById('btn-confirm-cancel').addEventListener('click', closeConfirmPopup);
  document.getElementById('btn-confirm-ok').addEventListener('click', () => {
    const fn = pendingConfirmAction;
    closeConfirmPopup();
    if (typeof fn === 'function') fn();
  });
  modalConfirm.addEventListener('click', (e) => {
    if (e.target === modalConfirm) closeConfirmPopup();
  });

  // Search & Filter
  elSearchInput.addEventListener('input', () => {
    searchQuery = elSearchInput.value;
    renderPeopleScreen();
  });

  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      filterButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.filter;
      renderPeopleScreen();
    });
  });

  // Install guide & Backup
  const btnInstallHelp = document.getElementById('btn-install-help');
  if (window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches) {
    btnInstallHelp.classList.add('hidden');
  }
  btnInstallHelp.addEventListener('click', openInstallGuide);
  document.getElementById('btn-backup').addEventListener('click', openBackupModal);
  document.getElementById('btn-close-info').addEventListener('click', () => modalInfo.classList.add('hidden'));
  modalInfo.addEventListener('click', (e) => {
    if (e.target === modalInfo) modalInfo.classList.add('hidden');
  });

  fileImportInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.people)) throw new Error('Invalid backup format');
        state = parsed;
        saveState();
        modalInfo.classList.add('hidden');
        goBackToPeople();
      } catch {
        alert('Could not restore file. Please choose a valid Debt Note JSON backup.');
      }
    };
    reader.readAsText(file);
  });

  // Browser History (supports iOS Safari edge-swipe Back & Forward)
  history.replaceState({ screen: 'people' }, '', window.location.pathname + window.location.search);
  window.addEventListener('popstate', (e) => {
    const st = e.state;
    if (st && st.screen === 'detail' && st.personId) {
      openPersonDetail(st.personId, { pushHistory: false });
    } else {
      showPeopleScreen();
    }
  });

  // In-app Swipe Back (Right ->) & Swipe Forward (<- Left)
  function isAnyModalOpen() {
    return (
      !modalNote.classList.contains('hidden') ||
      !modalPerson.classList.contains('hidden') ||
      !modalConfirm.classList.contains('hidden') ||
      !modalInfo.classList.contains('hidden')
    );
  }

  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartCardId = null;
  let trackingSwipe = false;

  document.addEventListener('touchstart', (e) => {
    if (isAnyModalOpen() || e.touches.length !== 1) {
      trackingSwipe = false;
      return;
    }
    const target = e.target;
    if (target && target.closest('input, textarea, select')) {
      trackingSwipe = false;
      return;
    }
    const t = e.touches[0];
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    const cardEl = target ? target.closest('.person-card') : null;
    touchStartCardId = cardEl ? cardEl.dataset.personId : null;
    trackingSwipe = true;
  }, { passive: true });

  document.addEventListener('touchend', (e) => {
    if (!trackingSwipe || isAnyModalOpen() || e.changedTouches.length !== 1) return;
    trackingSwipe = false;

    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;

    // Require clear horizontal swipe (> 55px and horizontal-dominant)
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.35) return;

    if (dx > 0 && activePersonId) {
      // Swipe Right on Detail Screen -> Back to People List
      goBackToPeople();
    } else if (dx < 0 && !activePersonId) {
      // Swipe Left on People List -> Forward to tapped card's person or last viewed person
      const targetId = touchStartCardId || lastViewedPersonId;
      if (targetId && state.people.some(p => p.id === targetId)) {
        openPersonDetail(targetId);
      }
    }
  }, { passive: true });

  // Register Offline Service Worker (with automatic update check)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        reg.update().catch(() => {});
      }).catch(() => {});
    });
  }

  // Initial Render
  renderPeopleScreen();
})();
