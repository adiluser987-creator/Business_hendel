import React, { createContext, useContext, useMemo, useState } from 'react';

export type AppLanguage = 'en' | 'gu';

const STORAGE_KEY = 'ms_namkeen_lang';

const TRANSLATIONS = {
  en: {
    brandName: 'MS Namkeen',
    brandSubtitle: 'MS Namkeen Operations',
    signOut: 'Sign Out',
    sell: 'Sell',
    quickSellTitle: 'Quick Sell & WhatsApp Bill',
    previewRole: 'Preview Role:',
    ownerFull: 'Owner (Full)',
    more: 'More',
    today: 'Today',
    yesterday: 'Yesterday',
    tomorrow: 'Tomorrow',
    noteLabel: 'NOTE',
    entry: 'entry',
    entries: 'entries',
    date: 'date',
    dates: 'dates',
    done: 'done',
    doneLabel: 'Done',
    cancel: 'Cancel',
    save: 'Save',
    saving: 'Saving...',
    delete: 'Delete',
    sure: 'Sure?',
    confirmDelete: 'Confirm Delete',
    confirmClear: 'Confirm Clear',
    start: 'Start',
    update: 'Update',
    complete: 'Complete',
    hide: 'Hide',
    view: 'View',
    all: 'All',
    expandAll: 'Expand All',
    summaryOnly: 'Summary Only',
    totalEntries: 'Total Entries:',
    queue: 'Queue',
    completed: 'Completed',
    assigned: 'Assigned',
    cooking: 'Cooking',
    packingNow: 'Packing Now',
    target: 'Target',
    weight: 'Weight',
    notes: 'Notes',
    optionalNote: 'Optional note...',
    nav: {
      overview: 'Dashboard',
      inventory: 'Inventory & Stock',
      raw_materials: 'Raw Materials',
      production: 'Production',
      packing: 'Packing',
      selling: 'Selling & Billing',
      sales_feri: 'Feri Routes',
      customers_ledger: 'Customers & Ledger',
      payments_due: 'Pending & Dues',
      role_management: 'Role Management',
      roles_settings: 'Backup & Settings',
    },
    navShort: {
      overview: 'Home',
      inventory: 'Stock',
      raw_materials: 'Kacho',
      production: 'Kata',
      packing: 'Packing',
      selling: 'Sell',
      sales_feri: 'Feri',
      customers_ledger: 'Khata',
      payments_due: 'Dues',
      role_management: 'Team',
      roles_settings: 'Backup',
    },
    auth: {
      connecting: 'Connecting to MS Namkeen workspace...',
      tagline: 'Factory & Distribution Operations',
      heroTitle: 'From Kadhai to Feri Delivery, Every Kilogram Accounted For.',
      signInTitle: 'Sign in to MS Namkeen',
      signInSubtitle: 'Workers sign in using the PIN provided by Admin. Business Admin signs in with Google.',
      workerLoginTitle: 'Worker Login (PIN Provided by Admin)',
      factoryCode: 'Factory Code',
      staffId: 'Staff ID / Mobile',
    },
    dashboard: {
      title: 'Daily Operations Dashboard',
      subtitle: 'Kata-based production, Master Packet tracking, instant WhatsApp billing, Feri routes & customer dues.',
      quickSell: 'Quick Sell / Bill',
      viewPrefix: 'View',
      kataBtn: 'Kata',
      packingBtn: 'Packing',
      feriBtn: 'Feri',
    },
    production: {
      kicker: 'Kata Production Board · 1 Kato = 20 kg Besan',
      title: 'Track Batches in Kata',
      subtitle: '0.5 kato = 10 kg besan · 1 kato = 20 kg besan · 2 kata = 40 kg besan. Record exact variable output (±kg) when done.',
      activeQueue: 'Active Queue',
      besanNeeded: 'kg besan needed',
      besanAvailable: 'Besan Available',
      addBesanHint: 'Add Besan in Kacho Mall',
      removeOld: 'Remove Old',
      assignBatch: 'Assign Kata Batch',
      addBatch: 'Add Kata Batch',
      planned: 'Planned:',
      emptyDate: 'No production batches found for',
      emptyQueue: 'No production batches in this queue. Tap "Assign Kata Batch" to add one.',
      batchSize: 'Batch Size',
      doneKata: 'Done Kata',
      pending: 'Pending',
      notLogged: 'Not logged',
      regularBatch: 'Regular Batch',
      orderPrefix: 'Order',
      usedPrefix: 'Used:',
      actualOutputKg: 'Actual Output (kg) — Flexible ±',
      actualOutputHint: 'Output is not fixed. Use -7/-5/-3/+3/+5/+7 kg to record less or extra yield.',
      lessBy: 'Less by',
      extraBy: 'Extra',
      exactTarget: 'Exact target output',
      saveBatch: 'Save Kata Batch',
      markCompleted: 'Mark Batch Completed',
      saveProgress: 'Save Progress Update',
      completeBatch: 'Complete Batch',
      updateProgress: 'Update Progress',
      actualKataMade: 'Actual Kata Made',
      kataSoFar: 'Kata Made So Far',
      rawMaterialsUsed: 'Raw Materials Used (Besan auto-calculated from Kata)',
      completionNote: 'Completion Note',
      progressNote: 'Progress Note',
      modalNewTitle: 'Assign Production Batch (Kata)',
      modalNewWorkerTitle: 'Add Production Task (Kata)',
      namkeenItem: 'Namkeen Item',
      selectKata: 'Select Kata (1 Kato = 20 kg Besan)',
      customKata: 'Custom Kata',
      orderType: 'Order Type',
      regularProd: 'Regular Production',
      customerOrdered: 'Customer Ordered',
      selectCustomer: 'Select Customer',
      instructions: 'Batch Instructions (Shown in Red)',
      instructionsPlaceholder: 'Important spice, frying, or priority note...',
      deleteAllConfirm: 'completed production entries? This removes old records cleanly. Product stock is not changed.',
      deleteAllPrefix: 'Delete all',
      statusUpdated: 'Status',
    },
    packing: {
      kicker: 'Master Packet System · 0.5 kg & 1 kg',
      title: 'Packing Board & Date Tracker',
      subtitleOwner: 'Only items in Production can be assigned. Workers see only started/ready items one old batch at a time.',
      subtitleWorker: 'Complete your current unlocked batch first to see the next batch. You can adjust packet count if output is less or more.',
      packetsWaiting: 'Packets Waiting',
      looseNeeded: 'Loose Needed',
      packetType: 'packet type',
      packetTypes: 'packet types',
      allPackets: 'All Packets',
      clearOld: 'Clear Old',
      packetMaster: 'Packet Master',
      assignPacking: 'Assign Packing',
      allTasks: 'All Tasks',
      workerView: 'What Worker Sees',
      workerPreviewBanner: 'Showing exactly what workers currently see: only started/completed production batches, strictly 1 oldest unfinished batch at a time.',
      workerCurrentBadge: 'Visible to Worker (Current)',
      workerLockedOldKata: 'Hidden from Worker (Complete old batch first)',
      workerWaitingProd: 'Hidden from Worker (Production not started)',
      workerLockBanner: 'Complete this current batch first to unlock',
      workerLockSuffix: 'newer waiting batch(es).',
      workerNoProdWarning: 'Waiting for Production to start the next item. No unlocked packing tasks right now.',
      noPacketTypesTitle: 'No packet types added yet.',
      noPacketTypesBody: 'Add your custom packet names & colors (e.g., Red Special, Classic Gold, Party Green) so you can assign 0.5 kg and 1 kg packing tasks cleanly.',
      addFirstPacket: 'Add First Packet',
      noProdForAssign: 'No items in Production yet. Add a Kata batch in Production first so it appears here for packing.',
      prodStatusCooking: 'Cooking',
      prodStatusReady: 'Ready',
      prodStatusAssigned: 'Not Started',
      looseReady: 'Loose Ready',
      shortBy: 'Short by',
      looseWord: 'loose',
      packWord: 'Pack',
      packetsLabel: 'Packets:',
      tapToExpand: 'Tap to expand',
      tapToCollapse: 'Tap header above to make small again.',
      packedDone: 'Packed Done',
      totalWeight: 'Total Weight',
      noMatch: 'No packing tasks match this filter.',
      noMatchDate: 'No packing entries found for',
      emptyClearTitle: 'Remove all',
      emptyClearBody: 'completed packing entries? Product packet inventory counts stay safe.',
      assignModalTitle: 'Assign Packing Task',
      assignModalSubtitle: 'Only namkeen items currently in Production appear here. Select packet type and 0.5 kg or 1 kg size.',
      stepItem: '1. Namkeen Item (From Production)',
      stepPacket: '2. Choose Master Packet',
      managePackets: '+ Manage Packets',
      stepSize: '3. Packet Size',
      stepTarget: '4. Target Packets',
      instructionsRed: 'Important Note (Shown in Red to Worker)',
      instructionsPlaceholder: 'Seal quality, box count, priority, mix warning...',
      preview: 'Preview',
      looseNeededPreview: 'Loose needed:',
      completeTitle: 'Complete Packing',
      updateTitle: 'Update Progress',
      actualPacketsLabel: 'Actual Packets Packed (Variable ±)',
      packetsSoFarLabel: 'Packets Packed So Far',
      varianceHint: 'Not fixed! Adjust less or more packets based on actual namkeen output.',
      lessLabel: 'less',
      extraLabel: 'extra',
      exactLabel: 'Exact target',
      convertsPrefix: 'Converts',
      convertsSuffix: 'into packed stock.',
      markCompleted: 'Mark Packing Completed',
      saveProgress: 'Save Progress Update',
      ownerNoteReadOnly: 'Important instruction from Owner',
      masterTitle: 'Packet Master',
      masterSubtitle: 'Add your packet names with colors. Sizes 0.5 kg and 1 kg are available automatically for every packet.',
      packetNameLabel: 'Packet Name',
      chooseColorLabel: 'Choose Pouch Color',
      customColorLabel: 'Custom:',
      addPacketBtn: 'Add Packet Type',
      savedPacketsLabel: 'Saved Packet Types',
      noSavedPackets: 'No packets created yet. Add your first packet above.',
      deleteQ: 'Delete?',
    },
  },
  gu: {
    brandName: 'MS Namkeen',
    brandSubtitle: 'MS Namkeen કામગીરી',
    signOut: 'બહાર નીકળો',
    sell: 'વેચાણ',
    quickSellTitle: 'ઝડપી વેચાણ અને WhatsApp બિલ',
    previewRole: 'રોલ જુઓ:',
    ownerFull: 'માલિક (બધું)',
    more: 'વધુ',
    today: 'આજે',
    yesterday: 'ગઈકાલે',
    tomorrow: 'આવતીકાલે',
    noteLabel: 'સૂચના',
    entry: 'એન્ટ્રી',
    entries: 'એન્ટ્રી',
    date: 'તારીખ',
    dates: 'તારીખો',
    done: 'પૂર્ણ',
    doneLabel: 'પૂર્ણ',
    cancel: 'રદ કરો',
    save: 'સેવ કરો',
    saving: 'સેવ થાય છે...',
    delete: 'કાઢો',
    sure: 'પાક્કું?',
    confirmDelete: 'કાઢી નાખો',
    confirmClear: 'સાફ કરો',
    start: 'શરૂ કરો',
    update: 'અપડેટ',
    complete: 'પૂર્ણ કરો',
    hide: 'છુપાવો',
    view: 'જુઓ',
    all: 'બધું',
    expandAll: 'બધું ખોલો',
    summaryOnly: 'ફક્ત સારાંશ',
    totalEntries: 'કુલ એન્ટ્રી:',
    queue: 'ચાલુ',
    completed: 'પૂર્ણ',
    assigned: 'આપેલું',
    cooking: 'બને છે',
    packingNow: 'પેકિંગ ચાલુ',
    target: 'લક્ષ્ય',
    weight: 'વજન',
    notes: 'નોંધ / સૂચના',
    optionalNote: 'વધારાની નોંધ...',
    nav: {
      overview: 'ડેશબોર્ડ',
      inventory: 'સ્ટોક અને માલ',
      raw_materials: 'કાચો માલ',
      production: 'પ્રોડક્શન (કાટા)',
      packing: 'પેકિંગ',
      selling: 'વેચાણ અને બિલિંગ',
      sales_feri: 'ફેરી રૂટ',
      customers_ledger: 'ગ્રાહક ખાતું',
      payments_due: 'બાકી રકમ',
      role_management: 'રોલ મેનેજમેન્ટ',
      roles_settings: 'બેકઅપ અને સેટિંગ',
    },
    navShort: {
      overview: 'હોમ',
      inventory: 'સ્ટોક',
      raw_materials: 'કાચો',
      production: 'કાટા',
      packing: 'પેકિંગ',
      selling: 'વેચાણ',
      sales_feri: 'ફેરી',
      customers_ledger: 'ખાતું',
      payments_due: 'બાકી',
      role_management: 'ટીમ',
      roles_settings: 'બેકઅપ',
    },
    auth: {
      connecting: 'MS Namkeen વર્કસ્પેસ ખૂલે છે...',
      tagline: 'ફેક્ટરી અને વિતરણ વ્યવસ્થા',
      heroTitle: 'કડાઈથી ફેરી ડિલિવરી સુધી, દરેક કિલોનો સાચો હિસાબ.',
      signInTitle: 'MS Namkeen માં લોગિન કરો',
      signInSubtitle: 'કામદાર Admin એ આપેલા PIN થી લોગિન કરે. Admin Google થી લોગિન કરે.',
      workerLoginTitle: 'કામદાર લોગિન (Admin નો PIN)',
      factoryCode: 'ફેક્ટરી કોડ',
      staffId: 'સ્ટાફ ID / મોબાઈલ',
    },
    dashboard: {
      title: 'દૈનિક કામગીરી ડેશબોર્ડ',
      subtitle: 'કાટા પ્રોડક્શન, માસ્ટર પેકેટ ટ્રેકિંગ, WhatsApp બિલિંગ, ફેરી રૂટ અને ગ્રાહક બાકી.',
      quickSell: 'ઝડપી વેચાણ / બિલ',
      viewPrefix: 'વ્યૂ',
      kataBtn: 'કાટા',
      packingBtn: 'પેકિંગ',
      feriBtn: 'ફેરી',
    },
    production: {
      kicker: 'કાટા પ્રોડક્શન બોર્ડ · ૧ કાટો = ૨૦ kg બેસન',
      title: 'કાટા મુજબ બેચ ટ્રેક કરો',
      subtitle: '૦.૫ કાટો = ૧૦ kg બેસન · ૧ કાટો = ૨૦ kg બેસન · ૨ કાટા = ૪૦ kg બેસન. પૂર્ણ કરતી વખતે સાચું વધ-ઘટ વજન (±kg) લખો.',
      activeQueue: 'ચાલુ બેચ',
      besanNeeded: 'kg બેસન જરૂરી',
      besanAvailable: 'ઉપલબ્ધ બેસન',
      addBesanHint: 'કાચા માલમાં બેસન ઉમેરો',
      removeOld: 'જૂનું કાઢો',
      assignBatch: 'નવો કાટો આપો',
      addBatch: 'નવો કાટો ઉમેરો',
      planned: 'આયોજન:',
      emptyDate: 'આ તારીખે કોઈ પ્રોડક્શન નથી:',
      emptyQueue: 'હાલમાં કોઈ કાટા બેચ નથી. "નવો કાટો આપો" દબાવો.',
      batchSize: 'બેચ સાઈઝ',
      doneKata: 'થયેલ કાટા',
      pending: 'બાકી',
      notLogged: 'નોંધ નથી',
      regularBatch: 'રેગ્યુલર બેચ',
      orderPrefix: 'ઓર્ડર',
      usedPrefix: 'વપરાયેલ:',
      actualOutputKg: 'સાચું તૈયાર વજન (kg) — વધ-ઘટ ±',
      actualOutputHint: 'તૈયાર માલ ફિક્સ હોતો નથી. -7/-5/-3/+3/+5/+7 kg થી ઓછો કે વધુ માલ નોંધો.',
      lessBy: 'ઓછો',
      extraBy: 'વધુ',
      exactTarget: 'બરાબર લક્ષ્ય જેટલું',
      saveBatch: 'કાટા બેચ સેવ કરો',
      markCompleted: 'બેચ પૂર્ણ કરો',
      saveProgress: 'પ્રગતિ સેવ કરો',
      completeBatch: 'બેચ પૂર્ણ કરો',
      updateProgress: 'પ્રગતિ અપડેટ',
      actualKataMade: 'સાચા બનેલા કાટા',
      kataSoFar: 'અત્યાર સુધીના કાટા',
      rawMaterialsUsed: 'વપરાયેલો કાચો માલ (બેસન કાટાથી ઓટો ગણાય)',
      completionNote: 'પૂર્ણ નોંધ',
      progressNote: 'ચાલુ કામની નોંધ',
      modalNewTitle: 'નવી પ્રોડક્શન બેચ આપો (કાટા)',
      modalNewWorkerTitle: 'નવું પ્રોડક્શન કામ ઉમેરો (કાટા)',
      namkeenItem: 'નમકીન આઈટમ',
      selectKata: 'કાટા પસંદ કરો (૧ કાટો = ૨૦ kg બેસન)',
      customKata: 'કસ્ટમ કાટા',
      orderType: 'ઓર્ડર પ્રકાર',
      regularProd: 'રેગ્યુલર પ્રોડક્શન',
      customerOrdered: 'ગ્રાહક ઓર્ડર',
      selectCustomer: 'ગ્રાહક પસંદ કરો',
      instructions: 'ખાસ સૂચના (લાલ રંગમાં દેખાશે)',
      instructionsPlaceholder: 'મસાલો, તળવાની સૂચના, અગત્યની નોંધ...',
      deleteAllConfirm: 'પૂર્ણ પ્રોડક્શન એન્ટ્રી કાઢી નાખવી છે? સ્ટોકમાં કોઈ ફેરફાર થશે નહીં.',
      deleteAllPrefix: 'બધી',
      statusUpdated: 'સ્થિતિ',
    },
    packing: {
      kicker: 'માસ્ટર પેકેટ સિસ્ટમ · 0.5 kg અને 1 kg',
      title: 'પેકિંગ બોર્ડ અને તારીખ ટ્રેકર',
      subtitleOwner: 'ફક્ત પ્રોડક્શનમાં રહેલી આઈટમ જ આપી શકાય. કામદારને ફક્ત શરૂ/તૈયાર થયેલો જૂનો એક જ કાટો પહેલા દેખાશે.',
      subtitleWorker: 'નવું પેકિંગ જોવા માટે પહેલા આ ચાલુ બેચ પૂર્ણ કરો. માલ ઓછો કે વધુ હોય તો પેકેટ સંખ્યા બદલી શકો છો.',
      packetsWaiting: 'બાકી પેકેટ',
      looseNeeded: 'લૂઝ જરૂરી',
      packetType: 'પેકેટ પ્રકાર',
      packetTypes: 'પેકેટ પ્રકાર',
      allPackets: 'બધા પેકેટ',
      clearOld: 'જૂનું કાઢો',
      packetMaster: 'પેકેટ માસ્ટર',
      assignPacking: 'પેકિંગ આપો',
      allTasks: 'બધું કામ',
      workerView: 'કામદારને શું દેખાય',
      workerPreviewBanner: 'આ બરાબર એ જ છે જે કામદારને દેખાય છે: ફક્ત શરૂ/પૂર્ણ પ્રોડક્શનવાળી અને સૌથી જૂની ૧ અપૂર્ણ બેચ.',
      workerCurrentBadge: 'કામદારને દેખાય છે (ચાલુ)',
      workerLockedOldKata: 'કામદારથી છુપાયેલું (જૂનો કાટો બાકી)',
      workerWaitingProd: 'કામદારથી છુપાયેલું (પ્રોડક્શન શરૂ નથી)',
      workerLockBanner: 'પહેલા આ ચાલુ બેચ પૂર્ણ કરો પછી ખુલશે:',
      workerLockSuffix: 'નવી રાહ જોતી બેચ.',
      workerNoProdWarning: 'આગળની આઈટમ પ્રોડક્શનમાં શરૂ થવાની રાહ છે. હાલમાં કોઈ ખુલ્લું પેકિંગ નથી.',
      noPacketTypesTitle: 'હજી કોઈ પેકેટ પ્રકાર ઉમેર્યો નથી.',
      noPacketTypesBody: 'તમારા પેકેટનું નામ અને કલર ઉમેરો (જેમ કે Red Special, Classic Gold) જેથી 0.5 kg અને 1 kg પેકિંગ સરળ રહે.',
      addFirstPacket: 'પહેલું પેકેટ ઉમેરો',
      noProdForAssign: 'હજી પ્રોડક્શનમાં કોઈ આઈટમ નથી. પહેલા પ્રોડક્શનમાં કાટા બેચ ઉમેરો.',
      prodStatusCooking: 'બને છે',
      prodStatusReady: 'તૈયાર',
      prodStatusAssigned: 'શરૂ નથી',
      looseReady: 'તૈયાર લૂઝ',
      shortBy: 'ઘટે છે',
      looseWord: 'લૂઝ',
      packWord: 'પેક કરો',
      packetsLabel: 'પેકેટ:',
      tapToExpand: 'મોટું જોવા ટચ કરો',
      tapToCollapse: 'નાનું કરવા ઉપર ટચ કરો.',
      packedDone: 'પેક થયેલ',
      totalWeight: 'કુલ વજન',
      noMatch: 'આ ફિલ્ટરમાં કોઈ પેકિંગ કામ નથી.',
      noMatchDate: 'આ તારીખે કોઈ પેકિંગ નથી:',
      emptyClearTitle: 'બધી',
      emptyClearBody: 'પૂર્ણ પેકિંગ એન્ટ્રી કાઢી નાખવી છે? પેકેટ સ્ટોક સુરક્ષિત રહેશે.',
      assignModalTitle: 'પેકિંગ કામ આપો',
      assignModalSubtitle: 'ફક્ત પ્રોડક્શનમાં રહેલી નમકીન આઈટમ જ દેખાય છે. પેકેટ અને 0.5 kg / 1 kg સાઈઝ પસંદ કરો.',
      stepItem: '1. નમકીન આઈટમ (પ્રોડક્શનમાંથી)',
      stepPacket: '2. માસ્ટર પેકેટ પસંદ કરો',
      managePackets: '+ પેકેટ મેનેજ',
      stepSize: '3. પેકેટ સાઈઝ',
      stepTarget: '4. લક્ષ્ય પેકેટ',
      instructionsRed: 'ખાસ સૂચના (કામદારને લાલ રંગમાં દેખાશે)',
      instructionsPlaceholder: 'સીલ ક્વોલિટી, બોક્સ ગિનતી, અગત્યની નોંધ...',
      preview: 'પૂર્વાવલોકન',
      looseNeededPreview: 'જરૂરી લૂઝ:',
      completeTitle: 'પેકિંગ પૂર્ણ કરો',
      updateTitle: 'પ્રગતિ અપડેટ કરો',
      actualPacketsLabel: 'સાચા પેક થયેલા પેકેટ (વધ-ઘટ ±)',
      packetsSoFarLabel: 'અત્યાર સુધી પેક થયેલા પેકેટ',
      varianceHint: 'ફિક્સ નથી! માલ ઓછો કે વધુ હોય તે મુજબ પેકેટ સંખ્યા બદલો.',
      lessLabel: 'ઓછા',
      extraLabel: 'વધુ',
      exactLabel: 'બરાબર લક્ષ્ય',
      convertsPrefix: 'કુલ',
      convertsSuffix: 'પેક સ્ટોકમાં જશે.',
      markCompleted: 'પેકિંગ પૂર્ણ ગણો',
      saveProgress: 'અપડેટ સેવ કરો',
      ownerNoteReadOnly: 'માલિક તરફથી ખાસ સૂચના',
      masterTitle: 'પેકેટ માસ્ટર',
      masterSubtitle: 'પેકેટનું નામ અને કલર ઉમેરો. 0.5 kg અને 1 kg સાઈઝ આપમેળે મળી જશે.',
      packetNameLabel: 'પેકેટનું નામ',
      chooseColorLabel: 'પાઉચનો કલર પસંદ કરો',
      customColorLabel: 'કસ્ટમ:',
      addPacketBtn: 'પેકેટ ઉમેરો',
      savedPacketsLabel: 'સેવ થયેલા પેકેટ',
      noSavedPackets: 'હજી કોઈ પેકેટ નથી. ઉપરથી પહેલું પેકેટ ઉમેરો.',
      deleteQ: 'કાઢવું?',
    },
  },
} as const;

export type TranslationDict = (typeof TRANSLATIONS)['en'];

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  toggleLang: () => void;
  t: TranslationDict;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  t: TRANSLATIONS.en,
});

function getInitialLang(): AppLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 'gu' ? 'gu' : 'en';
  } catch {
    return 'en';
  }
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(getInitialLang);

  const setLang = (next: AppLanguage) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage restrictions
    }
  };

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      setLang,
      toggleLang: () => setLang(lang === 'en' ? 'gu' : 'en'),
      t: (TRANSLATIONS[lang] as unknown as TranslationDict),
    }),
    [lang],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

interface LanguageToggleProps {
  dark?: boolean;
  className?: string;
}

export const LanguageToggle: React.FC<LanguageToggleProps> = ({ dark = false, className = '' }) => {
  const { lang, setLang } = useLanguage();

  return (
    <div
      role="group"
      aria-label="Language"
      className={`inline-flex items-center p-0.5 rounded-xl shrink-0 border ${
        dark
          ? 'bg-white/10 border-white/20'
          : 'bg-[#EDE8F4] border-[#DCD4E6]'
      } ${className}`}
    >
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`min-h-[34px] px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
          lang === 'en'
            ? dark
              ? 'bg-[#D97706] text-white'
              : 'bg-[#2B0854] text-white shadow-xs'
            : dark
              ? 'text-purple-100 hover:text-white'
              : 'text-stone-600 hover:text-stone-900'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('gu')}
        className={`min-h-[34px] px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
          lang === 'gu'
            ? dark
              ? 'bg-[#D97706] text-white'
              : 'bg-[#2B0854] text-white shadow-xs'
            : dark
              ? 'text-purple-100 hover:text-white'
              : 'text-stone-600 hover:text-stone-900'
        }`}
      >
        ગુ
      </button>
    </div>
  );
};
