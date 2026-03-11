import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';

// --- TASARIM (TAILWIND CSS) YÜKLEYİCİ ---
if (!document.getElementById('tailwind-cdn')) {
  const tailwindScript = document.createElement('script');
  tailwindScript.id = 'tailwind-cdn';
  tailwindScript.src = 'https://cdn.tailwindcss.com';
  document.head.appendChild(tailwindScript);
}

// Firebase Imports
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, User, signInWithCustomToken } from 'firebase/auth';
import { getFirestore, collection, onSnapshot, doc, setDoc, deleteDoc } from 'firebase/firestore';

// --- SİZİN FIREBASE AYARLARINIZ ---
const KENDI_FIREBASE_AYARLARIM = {
  apiKey: "AIzaSyBVq3Hvr_3g2giEu7zPnEDKgkWKaBrzsBY",
  authDomain: "akyavas-hts.firebaseapp.com",
  projectId: "akyavas-hts",
  storageBucket: "akyavas-hts.firebasestorage.app",
  messagingSenderId: "245455357063",
  appId: "1:245455357063:web:b3d296b985695094266422"
};

const appId = 'akyavas-hts';

declare const __firebase_config: any;
declare const __initial_auth_token: any;

const getFirebaseConfig = () => {
  if (typeof __firebase_config !== 'undefined' && __firebase_config) {
    return JSON.parse(__firebase_config);
  }
  return KENDI_FIREBASE_AYARLARIM;
};

// --- VERİ MODELLERİ ---
interface FinansalIslem { id: number; tarih: string; tur: 'Vekalet Ücreti' | 'Masraf Avansı (Giriş)' | 'Masraf Harcaması (Çıkış)'; tutar: number; aciklama: string; }
interface EvrakBaglantisi { id: number; isim: string; url: string; tarih: string; }
interface DavaDosyasi { id: number; dosyaNo: string; muvekkil: string; muvekkilId?: number; karsiTaraf: string; mahkeme: string; konu: string; durum: 'Derdest' | 'Kapalı' | 'İstinaf/Temyiz'; istinafMahkemesi?: string; durusmaTarihi?: string; notlar?: string; vekaletUcreti?: number; finansalIslemler?: FinansalIslem[]; evraklar?: EvrakBaglantisi[]; }
interface Muvekkil { 
  id: number; 
  adSoyad: string; 
  tcKimlik: string; 
  telefon: string; 
  eposta: string; 
  adres: string; 
  bankaBilgileri: string; 
}

type SayfaTipi = 'davalar' | 'muvekkiller' | 'ajanda' | 'detay';
type DetaySekmesi = 'notlar' | 'evraklar';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <!-- HATA GÖSTERİM EKRANI -->
    @if (sistemHatasi) {
      <div class="flex h-screen w-screen items-center justify-center bg-slate-900 text-white flex-col gap-6 p-8 text-center font-sans">
         <div class="w-20 h-20 bg-red-500 rounded-full flex items-center justify-center font-bold text-4xl shadow-lg shadow-red-500/50">!</div>
         <h2 class="text-2xl font-bold text-red-400 uppercase tracking-widest">Bağlantı Hatası</h2>
         <div class="bg-slate-800 p-6 rounded-xl max-w-lg border border-slate-700">
           <p class="text-slate-300 font-mono text-sm break-all">{{ sistemHatasi }}</p>
         </div>
         <p class="text-sm text-slate-500 mt-2">Lütfen Firebase kurallarını ve Authentication ayarlarını kontrol edin.</p>
         <button (click)="sayfayiYenile()" class="px-6 py-3 bg-white text-slate-900 font-bold rounded-xl mt-4 hover:bg-slate-200 transition-colors">Tekrar Dene</button>
      </div>
    } 
    <!-- YÜKLEME EKRANI -->
    @else if (!authInitialized) {
      <div class="flex h-screen w-screen items-center justify-center bg-slate-900 text-white flex-col gap-4 font-sans">
         <div class="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
         <h2 class="text-xl font-bold tracking-widest uppercase italic">Akyavaş HTS</h2>
         <p class="text-slate-400 text-sm animate-pulse">Sisteme giriş yapılıyor...</p>
      </div>
    } 
    <!-- ANA UYGULAMA -->
    @else {
      <div class="flex h-screen bg-slate-50 font-sans overflow-hidden">
        
        <!-- SIDEBAR -->
        <aside class="w-64 bg-slate-900 text-white flex flex-col shadow-2xl z-10 hidden md:flex shrink-0">
          <div class="p-8 border-b border-slate-800 flex flex-col items-center text-center gap-3">
            <div class="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-500/20 text-2xl font-black italic">A</div>
            <div>
              <h1 class="text-lg font-bold tracking-widest uppercase leading-none">Akyavaş</h1>
              <p class="text-[9px] tracking-[0.2em] text-slate-500 mt-2 uppercase font-bold">Hukuk Takip Sistemi</p>
            </div>
          </div>

          <nav class="flex-1 p-4 space-y-2 overflow-y-auto custom-scrollbar">
            <a (click)="sayfaDegistir('davalar')" [class]="getMenuClass('davalar')" class="flex items-center gap-3 px-4 py-3 rounded-xl transition-all cursor-pointer">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"></path></svg>
              <span class="font-medium">Dava Dosyaları</span>
            </a>
            <a (click)="sayfaDegistir('muvekkiller')" [class]="getMenuClass('muvekkiller')" class="flex items-center gap-3 px-4 py-3 rounded-xl transition-all cursor-pointer">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"></path></svg>
              <span class="font-medium">Müvekkil Yönetimi</span>
            </a>
            <a (click)="sayfaDegistir('ajanda')" [class]="getMenuClass('ajanda')" class="flex items-center gap-3 px-4 py-3 rounded-xl transition-all cursor-pointer">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
              <span class="font-medium">Ajanda</span>
            </a>
          </nav>

          <div class="p-4 border-t border-slate-800">
            <div class="bg-slate-800/50 p-3 rounded-xl flex items-center gap-3 border border-slate-700/50">
              <div class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
              <div class="overflow-hidden">
                <p class="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Bulut Bağlantısı</p>
                <p class="text-[10px] text-slate-500 truncate">{{ user?.uid || 'Bağlanıyor...' }}</p>
              </div>
            </div>
          </div>
        </aside>

        <!-- MAIN CONTENT -->
        <main class="flex-1 flex flex-col h-screen overflow-hidden">
          <header class="bg-white border-b border-slate-200 h-16 flex items-center justify-between px-8 shadow-sm flex-shrink-0">
            <h2 class="text-xl font-bold text-slate-800 uppercase tracking-tighter">
              @switch (aktifSayfa) {
                @case ('davalar') { Dosya Takip Listesi }
                @case ('muvekkiller') { Müvekkil Portföyü }
                @case ('ajanda') { Duruşma Takvimi }
                @case ('detay') { Dosya Detay ve Finans }
              }
            </h2>
            
            <div class="flex gap-2">
              @if (aktifSayfa === 'davalar') {
                <button (click)="dosyaFormunuAc()" class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-xs font-bold shadow-lg shadow-blue-600/20 transition-all">Yeni Dosya Ekle</button>
              } @else if (aktifSayfa === 'muvekkiller') {
                <button (click)="muvekkilFormunuAc()" class="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-xs font-bold shadow-lg shadow-indigo-600/20 transition-all">Yeni Müvekkil</button>
              } @else if (aktifSayfa === 'detay' && seciliDava) {
                <button (click)="dosyaFormunuAc(seciliDava)" class="bg-slate-800 hover:bg-black text-white px-4 py-2 rounded-lg text-xs font-bold shadow-md transition-all">Dosyayı Düzenle</button>
              }
            </div>
          </header>

          <div class="flex-1 overflow-auto p-8 custom-scrollbar relative">
             @if(islemYapiyor) {
               <div class="fixed top-4 right-4 bg-slate-900 text-white px-4 py-2 rounded-xl shadow-2xl flex items-center gap-3 z-[100] border border-slate-700 animate-in fade-in duration-300">
                 <div class="w-3 h-3 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                 <span class="text-[10px] font-bold uppercase tracking-widest">Bulut Senkronizasyonu...</span>
               </div>
             }

            @switch (aktifSayfa) {
              @case ('davalar') {
                <div class="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 mb-6 flex flex-col sm:flex-row gap-4 items-center">
                  <div class="flex-1 relative w-full">
                    <input [(ngModel)]="aramaMetni" type="text" placeholder="Dosya no, müvekkil veya mahkeme ara..." class="w-full pl-4 pr-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm transition-all">
                  </div>
                  <select [(ngModel)]="durumFiltresi" class="px-4 py-2.5 border border-slate-200 rounded-xl bg-white outline-none text-sm font-bold text-slate-600 w-full sm:w-auto">
                    <option value="Tümü">Tüm Durumlar</option>
                    <option value="Derdest">Derdest</option>
                    <option value="İstinaf/Temyiz">İstinaf/Temyiz</option>
                    <option value="Kapalı">Kapalı</option>
                  </select>
                </div>

                <div class="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  <div class="overflow-x-auto">
                    <table class="w-full text-left border-collapse min-w-max">
                      <thead>
                        <tr class="bg-slate-50 border-b border-slate-200 text-slate-400 uppercase text-[10px] font-black tracking-[0.1em]">
                          <th class="p-5">Dosya No</th>
                          <th class="p-5">Müvekkil</th>
                          <th class="p-5">Mahkeme / Konu</th>
                          <th class="p-5">Duruşma</th>
                          <th class="p-5">Durum</th>
                          <th class="p-5 text-right">İşlemler</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-slate-100">
                        @for (dava of filtrelenmisDavalar; track dava.id) {
                          <tr class="hover:bg-slate-50/50 transition-colors group">
                            <td class="p-5 font-black text-slate-800 text-sm">{{ dava.dosyaNo }}</td>
                            <td class="p-5 text-slate-600 font-bold text-sm">{{ dava.muvekkil }}</td>
                            <td class="p-5">
                              <div class="text-slate-800 font-semibold text-xs">{{ dava.mahkeme }}</div>
                              <div class="text-[10px] text-slate-400 mt-0.5 truncate max-w-[150px]">{{ dava.konu }}</div>
                            </td>
                            <td class="p-5 text-xs font-bold text-slate-500">
                               @if(dava.durusmaTarihi) {
                                 <span class="flex items-center gap-2">
                                   <div class="w-1.5 h-1.5 rounded-full bg-blue-500"></div>
                                   {{ formatTarih(dava.durusmaTarihi) }}
                                 </span>
                               } @else { <span class="text-slate-300">-</span> }
                            </td>
                            <td class="p-5">
                              <span (click)="durumDegistir(dava)" [class]="getDurumClass(dava.durum)" class="px-3 py-1 rounded-full text-[10px] font-black border uppercase tracking-wider cursor-pointer shadow-sm hover:scale-105 transition-transform active:scale-95 select-none">
                                {{ dava.durum }}
                              </span>
                            </td>
                            <td class="p-5 text-right">
                              <div class="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button (click)="detayaGit(dava)" class="p-2 text-blue-600 hover:bg-blue-50 rounded-xl transition-colors" title="Detay ve Finans"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg></button>
                                <button (click)="silmeOnayiIste(dava.id, 'dava')" class="p-2 text-red-400 hover:bg-red-50 rounded-xl transition-colors"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg></button>
                              </div>
                            </td>
                          </tr>
                        } @empty {
                          <tr>
                            <td colspan="6" class="p-20 text-center text-slate-400 font-bold italic">Kriterlere uygun dosya bulunamadı.</td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
              }

              @case ('muvekkiller') {
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                  @for (m of muvekkiller; track m.id) {
                    <div class="bg-white rounded-3xl shadow-sm border border-slate-200 p-8 flex flex-col hover:shadow-xl hover:border-blue-200 transition-all group h-full">
                       <div class="flex items-center gap-4 mb-6">
                         <div class="w-14 h-14 bg-gradient-to-br from-blue-500 to-indigo-600 text-white rounded-2xl flex items-center justify-center font-black text-2xl shadow-lg shadow-blue-500/20 shrink-0 group-hover:rotate-6 transition-transform">{{ m.adSoyad.charAt(0) }}</div>
                         <div class="flex-1 overflow-hidden">
                           <h3 class="font-black text-slate-800 text-lg leading-tight truncate">{{ m.adSoyad }}</h3>
                           <p class="text-[10px] font-bold text-slate-400 mt-1 uppercase tracking-widest">{{ m.tcKimlik || 'TC/VKN Yyok' }}</p>
                         </div>
                       </div>

                       <!-- YENİ BİLGİ ALANLARI -->
                       <div class="space-y-3 mb-8 flex-1">
                          <div class="flex items-center gap-3 text-slate-600">
                            <div class="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center text-slate-400 group-hover:text-blue-500 transition-colors shrink-0"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"></path></svg></div>
                            <span class="text-xs font-bold truncate">{{ m.telefon || 'Belirtilmedi' }}</span>
                          </div>

                          @if(m.eposta) {
                            <div class="flex items-center gap-3 text-slate-600">
                              <div class="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center text-slate-400 group-hover:text-blue-500 transition-colors shrink-0"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg></div>
                              <span class="text-xs font-bold truncate">{{ m.eposta }}</span>
                            </div>
                          }

                          @if(m.bankaBilgileri) {
                            <div class="flex items-center gap-3 text-slate-600">
                              <div class="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center text-slate-400 group-hover:text-blue-500 transition-colors shrink-0"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"></path></svg></div>
                              <span class="text-xs font-bold truncate" title="{{ m.bankaBilgileri }}">{{ m.bankaBilgileri }}</span>
                            </div>
                          }

                          @if(m.adres) {
                            <div class="flex items-start gap-3 text-slate-600">
                              <div class="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center text-slate-400 group-hover:text-blue-500 transition-colors shrink-0"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.242-4.243a8 8 0 1111.314 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"></path></svg></div>
                              <span class="text-[11px] font-medium leading-tight mt-1.5 line-clamp-2" title="{{ m.adres }}">{{ m.adres }}</span>
                            </div>
                          }
                       </div>

                       <div class="pt-5 border-t border-slate-100 flex justify-between items-center">
                          <div>
                            <p class="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1">Toplam Borç</p>
                            <p class="text-lg font-black text-rose-600">{{ formatPara(hesaplaMuvekkilFinans(m.id).kalanVekaletBorcu) }}</p>
                          </div>
                          <div class="flex gap-1 shrink-0">
                            <button (click)="muvekkilFormunuAc(m)" class="p-2.5 bg-slate-50 text-slate-400 hover:bg-blue-600 hover:text-white rounded-xl transition-all shadow-sm"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg></button>
                            <button (click)="silmeOnayiIste(m.id, 'muvekkil')" class="p-2.5 bg-slate-50 text-slate-400 hover:bg-red-500 hover:text-white rounded-xl transition-all shadow-sm"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg></button>
                          </div>
                       </div>
                    </div>
                  } @empty {
                    <div class="col-span-full py-20 text-center text-slate-400 font-bold italic">Müvekkil kaydı bulunmuyor.</div>
                  }
                </div>
              }

              @case ('ajanda') {
                <div class="max-w-4xl mx-auto space-y-6 animate-in fade-in zoom-in duration-500">
                  <div class="bg-white rounded-3xl shadow-xl border border-slate-200 p-10 relative overflow-hidden">
                    <div class="absolute top-0 right-0 w-40 h-40 bg-blue-500/5 rounded-full -mr-20 -mt-20"></div>
                    <h3 class="text-2xl font-black text-slate-800 mb-10 flex items-center gap-4 uppercase tracking-tighter">
                      <div class="w-10 h-10 bg-orange-100 text-orange-600 rounded-xl flex items-center justify-center"><svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg></div>
                      Yaklaşan Duruşma Takvimi
                    </h3>
                    <div class="space-y-6">
                      @for (dava of davalar; track dava.id) {
                        @if (dava.durusmaTarihi && dava.durum !== 'Kapalı') {
                          <div (click)="detayaGit(dava)" class="flex items-center gap-6 p-6 rounded-3xl border border-slate-100 bg-slate-50 hover:bg-white hover:shadow-xl hover:scale-[1.02] transition-all cursor-pointer group">
                             <div class="text-center min-w-[70px]">
                               <p class="text-[10px] font-black text-blue-600 uppercase tracking-widest">{{ formatTarihAy(dava.durusmaTarihi) }}</p>
                               <p class="text-3xl font-black text-slate-800 tracking-tighter">{{ formatTarihGun(dava.durusmaTarihi) }}</p>
                             </div>
                             <div class="flex-1 border-l border-slate-200 pl-6">
                               <h4 class="font-black text-slate-800 uppercase tracking-tight group-hover:text-blue-600 transition-colors">{{ dava.dosyaNo }} - {{ dava.muvekkil }}</h4>
                               <p class="text-xs font-bold text-slate-500 mt-1 uppercase">{{ dava.mahkeme }}</p>
                             </div>
                             <div class="text-right">
                               <span class="px-4 py-1.5 bg-white rounded-full text-[10px] font-black text-slate-600 border border-slate-200 shadow-sm uppercase tracking-widest">{{ hesaplaKalanGun(dava.durusmaTarihi) }}</span>
                             </div>
                          </div>
                        }
                      } @empty {
                        <div class="text-center py-20 text-slate-300 font-bold italic uppercase tracking-widest">Yakın zamanda duruşma bulunmuyor.</div>
                      }
                    </div>
                  </div>
                </div>
              }

              @case ('detay') {
                @if (seciliDava) {
                  <div class="max-w-7xl mx-auto space-y-8 animate-in fade-in duration-500">
                    <div class="flex items-center gap-5">
                      <button (click)="sayfaDegistir('davalar')" class="p-3 bg-white rounded-2xl shadow-sm border border-slate-200 text-slate-400 hover:text-blue-600 transition-all hover:scale-110 active:scale-90"><svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg></button>
                      <h2 class="text-3xl font-black text-slate-800 tracking-tighter uppercase italic">Dosya: {{ seciliDava.dosyaNo }}</h2>
                      <span [class]="getDurumClass(seciliDava.durum)" class="px-4 py-1.5 rounded-full text-xs font-black border ml-auto uppercase tracking-widest">{{ seciliDava.durum }}</span>
                    </div>

                    <div class="grid grid-cols-1 lg:grid-cols-12 gap-8">
                      <!-- SOL: NOTLAR VE EVRAKLAR -->
                      <div class="lg:col-span-8 space-y-8">
                        <div class="bg-white rounded-[2.5rem] shadow-sm border border-slate-200 overflow-hidden flex flex-col min-h-[600px]">
                           <div class="flex border-b border-slate-100 bg-slate-50/50 p-2 gap-2">
                             <button (click)="aktifDetaySekmesi = 'notlar'" [class.bg-white]="aktifDetaySekmesi === 'notlar'" [class.shadow-sm]="aktifDetaySekmesi === 'notlar'" [class.text-blue-600]="aktifDetaySekmesi === 'notlar'" class="flex-1 py-4 font-black text-xs uppercase tracking-[0.2em] rounded-[1.5rem] transition-all">Duruşma / Dosya Notları</button>
                             <button (click)="aktifDetaySekmesi = 'evraklar'" [class.bg-white]="aktifDetaySekmesi === 'evraklar'" [class.shadow-sm]="aktifDetaySekmesi === 'evraklar'" [class.text-blue-600]="aktifDetaySekmesi === 'evraklar'" class="flex-1 py-4 font-black text-xs uppercase tracking-[0.2em] rounded-[1.5rem] transition-all">Evrak Bağlantıları</button>
                           </div>
                           <div class="p-8 flex-1 flex flex-col">
                             @if (aktifDetaySekmesi === 'notlar') {
                               <textarea [(ngModel)]="seciliDava.notlar" (blur)="davaKaydetCloud(seciliDava)" placeholder="Bu dosyaya özel notları, tensip zaptı özetlerini veya eksik evrakları buraya işleyin. Her tıkladığınızda otomatik kaydedilir..." class="w-full h-full min-h-[400px] border-none outline-none resize-none bg-slate-50/50 rounded-3xl p-6 text-slate-700 leading-relaxed font-medium text-sm placeholder:italic"></textarea>
                             } @else {
                               <div class="space-y-6 h-full flex flex-col">
                                 <div class="flex gap-3">
                                   <input [(ngModel)]="yeniEvrak.isim" type="text" placeholder="Evrak Başlığı" class="w-1/3 p-3 border border-slate-200 rounded-2xl text-sm font-bold outline-none focus:border-blue-500">
                                   <input [(ngModel)]="yeniEvrak.url" type="text" placeholder="Google Drive / UYAP Linki" class="flex-1 p-3 border border-slate-200 rounded-2xl text-sm outline-none focus:border-blue-500">
                                   <button (click)="evrakEkle()" class="bg-blue-600 text-white px-8 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg shadow-blue-500/20 active:scale-95 transition-all">Ekle</button>
                                 </div>
                                 <div class="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 overflow-y-auto pr-2 custom-scrollbar">
                                   @for (evrak of seciliDava.evraklar; track evrak.id) {
                                     <div class="p-4 bg-white border border-slate-100 rounded-3xl flex items-center justify-between shadow-sm hover:shadow-md hover:border-blue-100 transition-all group">
                                       <div class="flex items-center gap-3 overflow-hidden">
                                         <div class="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center font-black group-hover:bg-blue-600 group-hover:text-white transition-all">DOC</div>
                                         <span class="text-sm font-bold text-slate-700 truncate mr-2">{{ evrak.isim }}</span>
                                       </div>
                                       <div class="flex gap-2 shrink-0">
                                         <a [href]="evrak.url" target="_blank" class="px-3 py-1.5 bg-slate-50 text-blue-600 font-black text-[10px] uppercase tracking-widest rounded-lg hover:bg-blue-50 transition-all border border-transparent hover:border-blue-200">AÇ</a>
                                         <button (click)="evrakSil(evrak.id)" class="p-1.5 text-red-200 hover:text-red-500 transition-colors"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button>
                                       </div>
                                     </div>
                                   } @empty {
                                      <div class="col-span-full py-20 text-center text-slate-300 italic font-bold">Henüz bir evrak bağlantısı eklenmedi.</div>
                                   }
                                 </div>
                               </div>
                             }
                           </div>
                        </div>
                      </div>

                      <!-- SAĞ: FİNANS PANALİ -->
                      <div class="lg:col-span-4 space-y-8">
                        <div class="bg-slate-900 rounded-[3rem] p-10 text-white shadow-2xl relative overflow-hidden flex flex-col gap-10">
                           <div class="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -mr-32 -mt-32 blur-3xl"></div>
                           
                           <div class="space-y-6 relative z-10">
                             <h4 class="font-black text-xs uppercase tracking-[0.3em] text-blue-400 mb-8 border-b border-white/10 pb-4">Dosya Finans Özeti</h4>
                             <div class="flex justify-between items-end">
                               <span class="text-white/40 text-[10px] font-black uppercase tracking-widest">Kalan Vekalet Ücreti</span>
                               <span class="text-3xl font-black text-rose-400 tracking-tighter leading-none">{{ formatPara(getDavaFinans(seciliDava).kalanVekalet) }}</span>
                             </div>
                             <div class="flex justify-between items-end pt-4 border-t border-white/5">
                               <span class="text-white/40 text-[10px] font-black uppercase tracking-widest">Emanet Masraf Kasası</span>
                               <span class="text-3xl font-black text-emerald-400 tracking-tighter leading-none">{{ formatPara(getDavaFinans(seciliDava).emanetBakiye) }}</span>
                             </div>
                           </div>

                           <div class="space-y-4 pt-10 border-t border-white/10 relative z-10">
                             <div class="space-y-1">
                               <label class="text-[10px] font-black text-blue-500 uppercase ml-1">İşlem Tutarı</label>
                               <input [(ngModel)]="yeniIslem.tutar" type="number" placeholder="0.00 ₺" class="w-full p-4 bg-white/5 border border-white/10 rounded-2xl text-white font-black text-lg outline-none focus:border-blue-500/50">
                             </div>
                             <div class="space-y-1">
                               <label class="text-[10px] font-black text-blue-500 uppercase ml-1">İşlem Türü</label>
                               <select [(ngModel)]="yeniIslem.tur" class="w-full p-4 bg-white/5 border border-white/10 rounded-2xl text-white text-xs font-bold outline-none cursor-pointer hover:bg-white/10 transition-all">
                                 <option value="Vekalet Ücreti" class="bg-slate-800">Vekalet Tahsilatı</option>
                                 <option value="Masraf Avansı (Giriş)" class="bg-slate-800">Müvekkilden Masraf Alındı</option>
                                 <option value="Masraf Harcaması (Çıkış)" class="bg-slate-800">Kasadan Masraf Yapıldı</option>
                               </select>
                             </div>
                             <div class="space-y-1 pb-4">
                               <label class="text-[10px] font-black text-blue-500 uppercase ml-1">Kısa Açıklama</label>
                               <input [(ngModel)]="yeniIslem.aciklama" type="text" placeholder="Harcama veya ödeme detay..." class="w-full p-4 bg-white/5 border border-white/10 rounded-2xl text-white text-sm font-medium outline-none">
                             </div>
                             <button (click)="finansalIslemEkle()" class="w-full bg-blue-600 hover:bg-blue-500 text-white py-5 rounded-[1.5rem] font-black text-xs uppercase tracking-widest shadow-xl shadow-blue-600/20 active:scale-95 transition-all">Hareketi İşle</button>
                           </div>

                           <div class="space-y-4 max-h-60 overflow-y-auto pr-2 custom-scrollbar relative z-10">
                              @for (islem of seciliDava.finansalIslemler; track islem.id) {
                                <div class="p-4 bg-white/5 border border-white/5 rounded-2xl flex items-center justify-between group">
                                   <div class="flex flex-col gap-1">
                                     <span class="text-[9px] font-black uppercase text-white/30 tracking-widest">{{ islem.tur }}</span>
                                     <span class="text-xs font-bold text-white/80">{{ islem.aciklama }}</span>
                                   </div>
                                   <div class="flex flex-col items-end gap-2">
                                     <span [class]="islem.tur === 'Masraf Harcaması (Çıkış)' ? 'text-rose-400' : 'text-emerald-400'" class="font-black text-sm">{{ islem.tur === 'Masraf Harcaması (Çıkış)' ? '-' : '+' }}{{ formatPara(islem.tutar) }}</span>
                                     <button (click)="finansalIslemSil(islem.id)" class="opacity-0 group-hover:opacity-100 p-1 text-white/20 hover:text-rose-400 transition-all"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button>
                                   </div>
                                </div>
                              }
                           </div>
                        </div>
                      </div>
                    </div>
                  </div>
                }
              }
            }
          </div>
        </main>
      </div>

      <!-- DOSYA FORM MODAL -->
      @if (davaFormAcik) {
        <div class="fixed inset-0 bg-slate-900/80 backdrop-blur-md flex items-center justify-center z-[200] p-4 animate-in fade-in duration-300">
          <div class="bg-white rounded-[3rem] shadow-2xl w-full max-w-xl p-12 space-y-10 animate-in zoom-in duration-500">
            <h3 class="text-3xl font-black text-slate-800 tracking-tighter uppercase italic">{{ formModu === 'ekle' ? 'Yeni Dosya Kaydı' : 'Dosya Güncelle' }}</h3>
            <div class="grid grid-cols-2 gap-6">
              <div class="space-y-1">
                <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2">Dosya Numarası</label>
                <input [(ngModel)]="islemGorenDava.dosyaNo" type="text" class="w-full p-4 bg-slate-50 border-none rounded-2xl font-black text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 transition-all">
              </div>
              <div class="space-y-1">
                <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2">Müvekkil Seçimi</label>
                <select [(ngModel)]="islemGorenDava.muvekkilId" class="w-full p-4 bg-slate-50 border-none rounded-2xl font-black text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 transition-all">
                  @for (m of muvekkiller; track m.id) { <option [value]="m.id">{{ m.adSoyad }}</option> }
                </select>
              </div>
              <div class="col-span-2 space-y-1">
                <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2">Mahkeme Bilgisi</label>
                <input [(ngModel)]="islemGorenDava.mahkeme" type="text" class="w-full p-4 bg-slate-50 border-none rounded-2xl font-black text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 transition-all">
              </div>
              <div class="col-span-2 space-y-1">
                <label class="text-[10px] font-black text-blue-500 uppercase tracking-widest ml-2">Dosya Konusu</label>
                <input [(ngModel)]="islemGorenDava.konu" type="text" class="w-full p-4 bg-slate-50 border-none rounded-2xl font-black text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 transition-all">
              </div>
              <div class="space-y-1">
                <label class="text-[10px] font-black text-orange-500 uppercase tracking-widest ml-2">Duruşma / Süre Tarihi</label>
                <input [(ngModel)]="islemGorenDava.durusmaTarihi" type="date" class="w-full p-4 bg-slate-50 border-none rounded-2xl font-black text-slate-700 outline-none focus:ring-2 focus:ring-orange-500 transition-all">
              </div>
              <div class="space-y-1">
                <label class="text-[10px] font-black text-blue-600 uppercase tracking-widest ml-2 italic">Anlaşılan Vekalet Ücreti (₺)</label>
                <input [(ngModel)]="islemGorenDava.vekaletUcreti" type="number" class="w-full p-4 bg-blue-50 border-none rounded-2xl font-black text-blue-700 outline-none focus:ring-2 focus:ring-blue-600 transition-all">
              </div>
            </div>
            <div class="flex gap-4 pt-6">
              <button (click)="davaFormKapat()" class="flex-1 py-5 text-slate-400 font-black uppercase tracking-[0.2em] text-xs hover:text-slate-600">Vazgeç</button>
              <button (click)="davaKaydet()" class="flex-[2] py-5 bg-slate-900 text-white rounded-[1.5rem] font-black text-xs uppercase tracking-[0.2em] shadow-2xl active:scale-95 transition-all">Sisteme Kaydet</button>
            </div>
          </div>
        </div>
      }

      <!-- MÜVEKKİL FORM MODAL (YENİLENMİŞ) -->
      @if (muvekkilFormAcik) {
        <div class="fixed inset-0 bg-slate-900/80 backdrop-blur-md flex items-center justify-center z-[200] p-4 animate-in fade-in duration-300">
          <div class="bg-white rounded-[3rem] shadow-2xl w-full max-w-xl p-10 space-y-8 animate-in zoom-in duration-500">
            <h3 class="text-3xl font-black text-slate-800 tracking-tighter uppercase">Müvekkil Bilgileri</h3>
            
            <div class="space-y-5 max-h-[55vh] overflow-y-auto pr-3 custom-scrollbar">
              <div class="space-y-1">
                <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2">Ad Soyad / Şirket Unvanı <span class="text-red-500">*</span></label>
                <input [(ngModel)]="islemGorenMuvekkil.adSoyad" type="text" class="w-full p-4 bg-slate-50 border-none rounded-2xl font-black text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500">
              </div>
              <div class="grid grid-cols-2 gap-4">
                <div class="space-y-1">
                  <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2">T.C. Kimlik / VKN</label>
                  <input [(ngModel)]="islemGorenMuvekkil.tcKimlik" type="text" class="w-full p-4 bg-slate-50 border-none rounded-2xl font-black text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500">
                </div>
                <div class="space-y-1">
                  <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2">Telefon Numarası</label>
                  <input [(ngModel)]="islemGorenMuvekkil.telefon" type="text" class="w-full p-4 bg-slate-50 border-none rounded-2xl font-black text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500">
                </div>
              </div>
              
              <!-- YENİ ALANLAR -->
              <div class="space-y-1">
                <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2">E-Posta Adresi</label>
                <input [(ngModel)]="islemGorenMuvekkil.eposta" type="email" placeholder="ornek@mail.com" class="w-full p-4 bg-slate-50 border-none rounded-2xl font-black text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500">
              </div>
              <div class="space-y-1">
                <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2">Banka ve IBAN Bilgileri</label>
                <input [(ngModel)]="islemGorenMuvekkil.bankaBilgileri" type="text" placeholder="Örn: Garanti Bankası TR..." class="w-full p-4 bg-slate-50 border-none rounded-2xl font-black text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500">
              </div>
              <div class="space-y-1">
                <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2">Açık Adres</label>
                <textarea [(ngModel)]="islemGorenMuvekkil.adres" rows="3" placeholder="Firma veya şahıs açık adresi..." class="w-full p-4 bg-slate-50 border-none rounded-2xl font-black text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500 resize-none text-sm"></textarea>
              </div>
            </div>

            <div class="flex gap-4 pt-4 border-t border-slate-100">
              <button (click)="muvekkilFormKapat()" class="flex-1 py-5 text-slate-400 font-black uppercase tracking-[0.2em] text-xs hover:bg-slate-50 rounded-[1.5rem] transition-colors">Vazgeç</button>
              <button (click)="muvekkilKaydet()" class="flex-[2] py-5 bg-indigo-600 text-white rounded-[1.5rem] font-black text-xs uppercase tracking-[0.2em] shadow-2xl active:scale-95 transition-all">Müvekkili Kaydet</button>
            </div>
          </div>
        </div>
      }

      <!-- SİLME ONAY MODAL -->
      @if (silinecekDavaId || silinecekMuvekkilId) {
        <div class="fixed inset-0 bg-rose-900/60 backdrop-blur-xl flex items-center justify-center z-[300] p-4 animate-in fade-in duration-300">
           <div class="bg-white rounded-[2.5rem] p-10 max-w-sm w-full text-center space-y-6 shadow-2xl animate-in zoom-in duration-500">
              <div class="w-20 h-20 bg-rose-100 text-rose-600 rounded-3xl flex items-center justify-center mx-auto mb-4 animate-bounce"><svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg></div>
              <h3 class="text-xl font-black text-slate-800 uppercase tracking-tighter">Kaydı Siliyorsunuz</h3>
              <p class="text-sm font-bold text-slate-400 italic leading-relaxed">Bu işlem geri alınamaz ve tüm bulut verileri kalıcı olarak silinecektir. Emin misiniz?</p>
              <div class="flex gap-3">
                <button (click)="silmeIptal()" class="flex-1 py-4 bg-slate-100 text-slate-400 font-black rounded-2xl">Vazgeç</button>
                <button (click)="silmeyiOnayla()" class="flex-[2] py-4 bg-rose-600 text-white font-black rounded-2xl shadow-lg shadow-rose-600/20 uppercase tracking-widest text-[10px]">Silmeyi Tamamla</button>
              </div>
           </div>
        </div>
      }
    }
  `,
  styles: [`.custom-scrollbar::-webkit-scrollbar { width: 5px; } .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 10px; }`]
})
export class App implements OnInit {
  // Firebase & State
  private cdr = inject(ChangeDetectorRef);
  user: User | null = null;
  authInitialized = false;
  yukleniyor = false;
  islemYapiyor = false;
  sistemHatasi = '';
  private db: any;

  // Veri Listeleri
  davalar: DavaDosyasi[] = [];
  muvekkiller: Muvekkil[] = [];
  
  // UI State
  aktifSayfa: SayfaTipi = 'davalar';
  seciliDava: DavaDosyasi | null = null;
  aktifDetaySekmesi: DetaySekmesi = 'notlar';
  
  aramaMetni = '';
  durumFiltresi = 'Tümü';
  
  // Form State
  davaFormAcik = false;
  muvekkilFormAcik = false;
  formModu: 'ekle' | 'duzenle' = 'ekle';
  islemGorenDava: Partial<DavaDosyasi> = {};
  islemGorenMuvekkil: Partial<Muvekkil> = {};
  
  yeniIslem: Partial<FinansalIslem> = { tur: 'Vekalet Ücreti' };
  yeniEvrak: Partial<EvrakBaglantisi> = {};
  
  silinecekDavaId: number | null = null;
  silinecekMuvekkilId: number | null = null;

  ngOnInit() {
    this.initFirebase();
  }

  sayfayiYenile() {
    window.location.reload();
  }

  // --- BULUT BAĞLANTISI ---
  async initFirebase() {
    try {
      this.sistemHatasi = '';
      const config = getFirebaseConfig();
      const app = initializeApp(config);
      const auth = getAuth(app);
      this.db = getFirestore(app);

      onAuthStateChanged(auth, (user: User | null) => {
        this.user = user;
        if (user) {
          this.authInitialized = true;
          this.sistemHatasi = ''; 
          this.verileriDinle();
        }
        this.cdr.detectChanges();
      });

      if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
        await signInWithCustomToken(auth, __initial_auth_token);
      } else {
        await signInAnonymously(auth);
      }
    } catch (e: any) {
      console.error('Firebase Hatası:', e);
      this.sistemHatasi = e.message || 'Firebase bağlantısı sağlanamadı.';
      this.authInitialized = true;
      this.cdr.detectChanges();
    }
  }

  verileriDinle() {
    if (!this.user) return;
    this.yukleniyor = true;

    // Davaları Dinle
    const dRef = collection(this.db, 'artifacts', appId, 'users', this.user.uid, 'davalar');
    onSnapshot(dRef, (sn: any) => {
      this.davalar = sn.docs.map((d: any) => ({ id: Number(d.id), ...d.data() }))
                          .sort((a: any, b: any) => b.id - a.id);
      
      if (this.seciliDava) {
        this.seciliDava = this.davalar.find((d: any) => d.id === this.seciliDava!.id) || null;
      }
      this.yukleniyor = false;
      this.cdr.detectChanges();
    }, (err: any) => {
      this.sistemHatasi = "Veritabanı izni reddedildi (Rules hatası).";
      this.yukleniyor = false;
      this.cdr.detectChanges();
    });

    // Müvekkilleri Dinle
    const mRef = collection(this.db, 'artifacts', appId, 'users', this.user.uid, 'muvekkiller');
    onSnapshot(mRef, (sn: any) => {
      this.muvekkiller = sn.docs.map((d: any) => ({ id: Number(d.id), ...d.data() }))
                              .sort((a: any, b: any) => b.id - a.id);
      this.cdr.detectChanges();
    }, (err: any) => {
      this.sistemHatasi = "Veritabanı izni reddedildi (Rules hatası).";
      this.yukleniyor = false;
      this.cdr.detectChanges();
    });
  }

  // --- BULUT KAYIT METOTLARI ---
  async davaKaydetCloud(d: DavaDosyasi) {
    if (!this.user) return;
    this.islemYapiyor = true;
    try {
      await setDoc(doc(this.db, 'artifacts', appId, 'users', this.user.uid, 'davalar', d.id.toString()), d);
    } finally {
      this.islemYapiyor = false;
    }
  }

  async muvekkilKaydetCloud(m: Muvekkil) {
    if (!this.user) return;
    this.islemYapiyor = true;
    try {
      await setDoc(doc(this.db, 'artifacts', appId, 'users', this.user.uid, 'muvekkiller', m.id.toString()), m);
    } finally {
      this.islemYapiyor = false;
    }
  }

  // --- NAVİGASYON ---
  sayfaDegistir(s: SayfaTipi) {
    this.aktifSayfa = s;
    if (s !== 'detay') this.seciliDava = null;
    this.aramaMetni = '';
  }

  detayaGit(d: DavaDosyasi) {
    this.seciliDava = d;
    this.aktifSayfa = 'detay';
    this.aktifDetaySekmesi = 'notlar';
    this.yeniIslem = { tur: 'Vekalet Ücreti', tarih: new Date().toISOString().split('T')[0] };
  }

  getMenuClass(s: SayfaTipi): string {
    const base = "flex items-center gap-3 px-4 py-3 rounded-xl transition-all cursor-pointer ";
    return (this.aktifSayfa === s || (s === 'davalar' && this.aktifSayfa === 'detay'))
      ? base + "bg-blue-600 text-white shadow-xl shadow-blue-600/20"
      : base + "text-slate-400 hover:bg-slate-800 hover:text-white";
  }

  get filtrelenmisDavalar() {
    return this.davalar.filter((d: any) => {
      const s = this.aramaMetni.toLowerCase();
      const mS = d.dosyaNo.toLowerCase().includes(s) || d.muvekkil.toLowerCase().includes(s) || d.mahkeme.toLowerCase().includes(s);
      const mD = this.durumFiltresi === 'Tümü' || d.durum === this.durumFiltresi;
      return mS && mD;
    });
  }

  // --- DAVA İŞLEMLERİ ---
  dosyaFormunuAc(d?: DavaDosyasi) {
    this.formModu = d ? 'duzenle' : 'ekle';
    this.islemGorenDava = d ? { ...d } : { durum: 'Derdest', vekaletUcreti: 0 };
    if (this.muvekkiller.length > 0 && !this.islemGorenDava.muvekkilId) {
      this.islemGorenDava.muvekkilId = this.muvekkiller[0].id;
    }
    this.davaFormAcik = true;
  }

  davaFormKapat() { this.davaFormAcik = false; }

  davaKaydet() {
    if (!this.islemGorenDava.dosyaNo || !this.islemGorenDava.muvekkilId) {
      alert("Lütfen Dosya No ve Müvekkil alanlarını doldurun!");
      return;
    }
    const m = this.muvekkiller.find((x: any) => x.id == this.islemGorenDava.muvekkilId);
    const data: DavaDosyasi = {
      id: this.formModu === 'ekle' ? Date.now() : (this.islemGorenDava as DavaDosyasi).id,
      dosyaNo: this.islemGorenDava.dosyaNo!,
      muvekkilId: m!.id,
      muvekkil: m!.adSoyad,
      karsiTaraf: this.islemGorenDava.karsiTaraf || '-',
      mahkeme: this.islemGorenDava.mahkeme || '-',
      konu: this.islemGorenDava.konu || '-',
      durum: this.islemGorenDava.durum as any,
      durusmaTarihi: this.islemGorenDava.durusmaTarihi,
      vekaletUcreti: this.islemGorenDava.vekaletUcreti || 0,
      notlar: this.islemGorenDava.notlar || '',
      finansalIslemler: this.islemGorenDava.finansalIslemler || [],
      evraklar: this.islemGorenDava.evraklar || []
    };
    this.davaKaydetCloud(data);
    this.davaFormKapat();
  }

  durumDegistir(d: DavaDosyasi) {
    const k = {...d};
    if (k.durum === 'Derdest') k.durum = 'İstinaf/Temyiz';
    else if (k.durum === 'İstinaf/Temyiz') k.durum = 'Kapalı';
    else k.durum = 'Derdest';
    this.davaKaydetCloud(k);
  }

  // --- MÜVEKKİL İŞLEMLERİ ---
  muvekkilFormunuAc(m?: Muvekkil) {
    this.formModu = m ? 'duzenle' : 'ekle';
    this.islemGorenMuvekkil = m ? { ...m } : {};
    this.muvekkilFormAcik = true;
  }
  
  muvekkilFormKapat() { this.muvekkilFormAcik = false; }
  
  muvekkilKaydet() {
    if (!this.islemGorenMuvekkil.adSoyad) {
      alert("Lütfen en azından bir İsim/Unvan giriniz.");
      return;
    }
    const data: Muvekkil = {
      id: this.formModu === 'ekle' ? Date.now() : (this.islemGorenMuvekkil as Muvekkil).id,
      adSoyad: this.islemGorenMuvekkil.adSoyad!,
      tcKimlik: this.islemGorenMuvekkil.tcKimlik || '',
      telefon: this.islemGorenMuvekkil.telefon || '',
      eposta: this.islemGorenMuvekkil.eposta || '',
      adres: this.islemGorenMuvekkil.adres || '',
      bankaBilgileri: this.islemGorenMuvekkil.bankaBilgileri || ''
    };
    this.muvekkilKaydetCloud(data);
    this.muvekkilFormKapat();
  }

  // --- FİNANS & EVRAK ---
  finansalIslemEkle() {
    if (!this.yeniIslem.tutar || !this.yeniIslem.aciklama) return;
    const islem: FinansalIslem = {
      id: Date.now(),
      tarih: new Date().toISOString().split('T')[0],
      tur: this.yeniIslem.tur as any,
      tutar: this.yeniIslem.tutar,
      aciklama: this.yeniIslem.aciklama
    };
    const k = {...this.seciliDava!};
    if (!k.finansalIslemler) k.finansalIslemler = [];
    k.finansalIslemler.unshift(islem);
    this.davaKaydetCloud(k);
    this.yeniIslem = { tur: this.yeniIslem.tur, tutar: undefined, aciklama: '' };
  }

  finansalIslemSil(id: number) {
    const k = {...this.seciliDava!};
    k.finansalIslemler = k.finansalIslemler!.filter(x => x.id !== id);
    this.davaKaydetCloud(k);
  }

  evrakEkle() {
    if (!this.yeniEvrak.isim || !this.yeniEvrak.url) return;
    const e: EvrakBaglantisi = {
      id: Date.now(),
      isim: this.yeniEvrak.isim,
      url: this.yeniEvrak.url,
      tarih: new Date().toISOString()
    };
    const k = {...this.seciliDava!};
    if (!k.evraklar) k.evraklar = [];
    k.evraklar.unshift(e);
    this.davaKaydetCloud(k);
    this.yeniEvrak = {};
  }

  evrakSil(id: number) {
    const k = {...this.seciliDava!};
    k.evraklar = k.evraklar!.filter(x => x.id !== id);
    this.davaKaydetCloud(k);
  }

  // --- YARDIMCILAR & HESAPLAR ---
  getDavaFinans(dava: DavaDosyasi) {
    let vek = 0, g = 0, c = 0;
    (dava.finansalIslemler || []).forEach(i => {
      if (i.tur === 'Vekalet Ücreti') vek += i.tutar;
      if (i.tur === 'Masraf Avansı (Giriş)') g += i.tutar;
      if (i.tur === 'Masraf Harcaması (Çıkış)') c += i.tutar;
    });
    return { kalanVekalet: Math.max(0, (dava.vekaletUcreti || 0) - vek), emanetBakiye: g - c };
  }

  hesaplaMuvekkilFinans(mId: number) {
    let vb = 0;
    this.davalar.filter((d: any) => d.muvekkilId === mId).forEach((d: any) => vb += this.getDavaFinans(d).kalanVekalet);
    return { kalanVekaletBorcu: vb };
  }

  getDurumClass(d: string) {
    const b = "bg-opacity-10 border-opacity-50 ";
    if (d === 'Derdest') return b + "bg-green-500 text-green-700 border-green-500";
    if (d === 'İstinaf/Temyiz') return b + "bg-orange-500 text-orange-700 border-orange-500";
    return b + "bg-slate-500 text-slate-500 border-slate-500";
  }

  formatPara(v: number) { return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(v || 0); }
  formatTarih(s: string) { return new Date(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }); }
  formatTarihGun(s: string) { return new Date(s).getDate().toString(); }
  formatTarihAy(s: string) { return new Date(s).toLocaleDateString('tr-TR', { month: 'short' }); }
  hesaplaKalanGun(s: string) {
    const fark = Math.ceil((new Date(s).getTime() - new Date().getTime()) / (1000 * 3600 * 24));
    return fark < 0 ? 'Geçti' : (fark === 0 ? 'Bugün' : fark + ' Gün Kaldı');
  }

  silmeOnayiIste(id: number, t: 'dava'|'muvekkil') { 
    if(t === 'dava') this.silinecekDavaId = id; 
    else this.silinecekMuvekkilId = id; 
  }
  silmeIptal() { this.silinecekDavaId = null; this.silinecekMuvekkilId = null; }
  
  async silmeyiOnayla() {
    if (!this.user) return;
    if (this.silinecekDavaId) {
      await deleteDoc(doc(this.db, 'artifacts', appId, 'users', this.user.uid, 'davalar', this.silinecekDavaId.toString()));
    } else if (this.silinecekMuvekkilId) {
      await deleteDoc(doc(this.db, 'artifacts', appId, 'users', this.user.uid, 'muvekkiller', this.silinecekMuvekkilId.toString()));
    }
    this.silmeIptal();
  }
}

bootstrapApplication(App);