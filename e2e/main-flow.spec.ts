import { test, expect } from '@playwright/test';

test.describe('Pilates Cadillac Monitor — Main Workflow', () => {
  test('navigates core flow: add participant -> create session -> score -> check statistics & reports', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Tambah peserta baru dengan consent
    await page.getByRole('link', { name: 'Peserta' }).click();
    await page.getByRole('button', { name: 'Tambah Peserta' }).click();
    await page.getByLabel('Kode Peserta *').fill('P99');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.getByText('P99')).toBeVisible();

    // 2. Buat sesi PRE & POST untuk Roll Back
    await page.getByRole('link', { name: 'Sesi & Rekaman' }).click();
    await page.getByRole('button', { name: /Simpan Sesi Roll Back/i }).click();
    await page.locator('select').nth(2).selectOption('POST');
    await page.getByRole('button', { name: /Simpan Sesi Roll Back/i }).click();

    // 3. Beri skor pada halaman Penilaian
    await page.getByRole('link', { name: 'Penilaian' }).click();
    await page.getByRole('button', { name: /Simpan Skor Final/i }).click();

    // 4. Pastikan halaman Statistik & Laporan dapat dibuka tanpa error
    await page.getByRole('link', { name: 'Statistik' }).click();
    await expect(page.getByText('Analisis Statistik Nonparametrik')).toBeVisible();

    await page.getByRole('link', { name: 'Laporan' }).click();
    await expect(page.getByText('Laporan & Ekspor Data')).toBeVisible();
  });
});
