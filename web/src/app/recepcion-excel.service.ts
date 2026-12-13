import { Injectable } from '@angular/core';
import * as ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

export interface RecepcionMP {
  id: number;
  nroPalet: string | number;
  camara: string;
  posicion: string;
  nroFolio: string;
  cqr: string;
  fechaRecepcion: string;
  nombreProducto: string;
  proveedor: string;
  envase: string;
  fechaFaena: string;
  nroFacturaGuia: string;
  nroBultos: number;
  pesoBruto: number;
  taraPalet: number;
  taraCaja: number;
  nacionalidad: string;
  responsable: string;
  ordenCompra: string;
  pesoNeto: number;
}

@Injectable({
  providedIn: 'root'
})
export class RecepcionExcelService {

  /**
   * 1. Descarga HOJA_RECEPCION_ (Formato REG. POE-48) solo con valores, sin fórmulas.
   */
  async descargarHojaRecepcionPOE48(registros: RecepcionMP[], fecha: string): Promise<void> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('HOJA_RECEPCION');

    sheet.mergeCells('A1:L1');
    const titulo = sheet.getCell('A1');
    titulo.value = `REG. POE-48 - HOJA DE RECEPCIÓN MATERIA PRIMA (${fecha})`;
    titulo.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    titulo.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } };
    titulo.alignment = { horizontal: 'center', vertical: 'middle' };
    sheet.getRow(1).height = 28;

    const headers = [
      'N° PALET', 'N° FOLIO', 'NOMBRE DEL PRODUCTO', 'PROVEEDOR',
      'MARCA ENVASE', 'FECHA FAENA', 'FACTURA / GUÍA', 'N° CAJAS',
      'PESO BRUTO', 'TARA PALET', 'T. CAJAS', 'PESO NETO (KG)'
    ];

    const headerRow = sheet.addRow(headers);
    headerRow.eachCell((cell) => {
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF000000' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = this.bordeFino();
    });
    headerRow.height = 24;

    let totalCajas = 0;
    let totalBruto = 0;
    let totalNeto = 0;

    registros.forEach((r) => {
      const pesoNetoCalculado = this.round2(
        r.pesoNeto || (r.pesoBruto - r.taraPalet - (r.nroBultos * r.taraCaja))
      );

      totalCajas += Number(r.nroBultos || 0);
      totalBruto += Number(r.pesoBruto || 0);
      totalNeto += pesoNetoCalculado;

      const row = sheet.addRow([
        r.nroPalet,
        r.nroFolio,
        r.nombreProducto,
        r.proveedor,
        r.envase,
        r.fechaFaena,
        r.nroFacturaGuia,
        r.nroBultos,
        r.pesoBruto,
        r.taraPalet,
        r.taraCaja,
        pesoNetoCalculado
      ]);

      row.eachCell((cell, colNumber) => {
        cell.font = { name: 'Arial', size: 10 };
        cell.border = this.bordeFino();
        if (colNumber >= 8) {
          cell.alignment = { horizontal: 'right' };
          cell.numFmt = colNumber === 8 ? '#,##0' : '#,##0.00';
        }
      });
    });

    const totalRow = sheet.addRow([
      '', '', 'TOTAL GENERAL', '', '', '', '',
      totalCajas,
      this.round2(totalBruto),
      '', '',
      this.round2(totalNeto)
    ]);

    totalRow.eachCell((cell, colNumber) => {
      cell.font = { name: 'Arial', size: 10, bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
      cell.border = this.bordeFino();
      if (colNumber >= 8 && cell.value !== '') {
        cell.alignment = { horizontal: 'right' };
        cell.numFmt = colNumber === 8 ? '#,##0' : '#,##0.00';
      }
    });

    const anchos = [12, 14, 30, 22, 16, 14, 16, 11, 13, 12, 10, 16];
    anchos.forEach((w, i) => (sheet.getColumn(i + 1).width = w));

    await this.guardarArchivo(workbook, `HOJA_RECEPCION_${fecha}.xlsx`);
  }

  /**
   * 2. Descarga INFORME RECEPCION agrupado por Producto + Proveedor + Envase, sin fórmulas.
   */
  async descargarInformeRecepcion(registros: RecepcionMP[], fecha: string): Promise<void> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('INFORME_RECEPCION');

    const mapa = new Map<string, {
      producto: string;
      proveedor: string;
      envase: string;
      palets: number;
      cajas: number;
      pesoNeto: number;
    }>();

    registros.forEach((r) => {
      const clave = `${r.nombreProducto}|${r.proveedor}|${r.envase}`;
      const actual = mapa.get(clave) || {
        producto: r.nombreProducto,
        proveedor: r.proveedor,
        envase: r.envase,
        palets: 0,
        cajas: 0,
        pesoNeto: 0
      };
      actual.palets += 1;
      actual.cajas += Number(r.nroBultos || 0);
      actual.pesoNeto = this.round2(actual.pesoNeto + Number(r.pesoNeto || 0));
      mapa.set(clave, actual);
    });

    sheet.mergeCells('A1:F1');
    const titulo = sheet.getCell('A1');
    titulo.value = `INFORME RESUMEN DE RECEPCIÓN (${fecha})`;
    titulo.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    titulo.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E75B6' } };
    titulo.alignment = { horizontal: 'center', vertical: 'middle' };
    sheet.getRow(1).height = 28;

    const headerRow = sheet.addRow([
      'PRODUCTO', 'PROVEEDOR', 'ENVASE', 'CANT. PALETS', 'TOTAL CAJAS', 'TOTAL PESO NETO (KG)'
    ]);
    headerRow.eachCell((cell) => {
      cell.font = { name: 'Arial', size: 10, bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = this.bordeFino();
    });

    let totalPalets = 0;
    let totalCajas = 0;
    let totalKilos = 0;

    Array.from(mapa.values()).forEach((item) => {
      totalPalets += item.palets;
      totalCajas += item.cajas;
      totalKilos = this.round2(totalKilos + item.pesoNeto);

      const row = sheet.addRow([
        item.producto, item.proveedor, item.envase,
        item.palets, item.cajas, item.pesoNeto
      ]);
      row.eachCell((cell, col) => {
        cell.font = { name: 'Arial', size: 10 };
        cell.border = this.bordeFino();
        if (col >= 4) {
          cell.alignment = { horizontal: 'right' };
          cell.numFmt = col === 6 ? '#,##0.00' : '#,##0';
        }
      });
    });

    const totalRow = sheet.addRow([
      'TOTAL GENERAL', '', '', totalPalets, totalCajas, totalKilos
    ]);
    totalRow.eachCell((cell, col) => {
      cell.font = { name: 'Arial', size: 10, bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
      cell.border = this.bordeFino();
      if (col >= 4) {
        cell.alignment = { horizontal: 'right' };
        cell.numFmt = col === 6 ? '#,##0.00' : '#,##0';
      }
    });

    [32, 24, 18, 15, 15, 22].forEach((w, i) => (sheet.getColumn(i + 1).width = w));

    await this.guardarArchivo(workbook, `INFORME_RECEPCION_${fecha}.xlsx`);
  }

  private bordeFino(): Partial<ExcelJS.Borders> {
    const thin: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FFBFBFBF' } };
    return { top: thin, left: thin, bottom: thin, right: thin };
  }

  private round2(num: number): number {
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

  private async guardarArchivo(workbook: ExcelJS.Workbook, nombreArchivo: string): Promise<void> {
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    saveAs(blob, nombreArchivo);
  }
}
