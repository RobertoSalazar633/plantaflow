import { Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

@Component({
  selector: 'app-camara-3d-visor',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div style="margin-bottom: 14px; border: 1px solid #cbd5e1; border-radius: 12px; overflow: hidden; background: #0f172a;">
      <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; background:#1e293b; color:#e2e8f0; font-size:0.8rem;">
        <span>🧊 <strong>Vista 3D en Vivo</strong> · Arrastra para rotar · Rueda/Pellizco para zoom · Clic en un pallet para ver detalle</span>
        <span style="color:#38bdf8; font-weight:600;">{{ detalle?.lotes?.length || 0 }} pallets activos</span>
      </div>
      <div #canvasHost style="width: 100%; height: 340px; position: relative; cursor: grab;"></div>
      @if (palletSeleccionado) {
        <div style="padding:10px 14px; background:#0b1220; color:#f8fafc; border-top:1px solid #334155; display:flex; flex-wrap:wrap; gap:14px; font-size:0.82rem;">
          <span>📦 <strong>Pallet:</strong> {{ palletSeleccionado.nro_pallet }}</span>
          <span>🏷️ <strong>Folio:</strong> {{ palletSeleccionado.folio_prodea }}</span>
          <span>📍 <strong>Posición:</strong> {{ palletSeleccionado.posicion_rack || 'Piso/Rack' }}</span>
          <span>🏭 <strong>Marca:</strong> {{ palletSeleccionado.marca || '-' }}</span>
          <span>📅 <strong>Faena:</strong> {{ (palletSeleccionado.fecha_faena || '') | slice:0:10 }}</span>
          <span style="color:#4ade80; font-weight:700;">● {{ palletSeleccionado.estado_operativo }}</span>
        </div>
      }
    </div>
  `
})
export class Camara3dVisorComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() detalle: any;
  @ViewChild('canvasHost', { static: true }) canvasHost!: ElementRef<HTMLDivElement>;

  palletSeleccionado: any = null;

  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private renderer?: THREE.WebGLRenderer;
  private controls?: OrbitControls;
  private animId = 0;
  private palletMeshes: THREE.Mesh[] = [];
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private listo = false;

  ngAfterViewInit(): void {
    this.listo = true;
    this.construirEscena();
  }

  ngOnChanges(): void {
    this.palletSeleccionado = null;
    if (this.listo) this.construirEscena();
  }

  ngOnDestroy(): void {
    this.limpiar();
  }

  private limpiar(): void {
    if (this.animId) cancelAnimationFrame(this.animId);
    this.controls?.dispose();
    this.renderer?.dispose();
    this.palletMeshes = [];
    if (this.canvasHost?.nativeElement) {
      this.canvasHost.nativeElement.innerHTML = '';
    }
  }

  private construirEscena(): void {
    this.limpiar();
    if (!this.detalle) return;

    const host = this.canvasHost.nativeElement;
    const width = host.clientWidth || 700;
    const height = host.clientHeight || 340;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0f172a');
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 200);
    camera.position.set(11, 8, 13);
    this.camera = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);
    this.renderer = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 1.8, 0);
    this.controls = controls;

    // Iluminación fría de cámara
    scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.1);
    dirLight.position.set(10, 18, 12);
    scene.add(dirLight);

    // Piso y grilla
    const grid = new THREE.GridHelper(22, 22, 0x334155, 0x1e293b);
    scene.add(grid);

    const lotes: any[] = this.detalle.lotes || [];
    const totalPos = Math.min(Math.max(Number(this.detalle.total_posiciones) || 12, lotes.length, 6), 36);
    const cols = Math.min(6, Math.max(3, Math.ceil(totalPos / 3)));
    const niveles = 3;

    // Estructura de racks (postes azules y vigas naranjas)
    const posteMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.4, roughness: 0.5 });
    const vigaMat = new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.2, roughness: 0.6 });
    const anchoCelda = 2.0;
    const altoNivel = 1.65;
    const offsetX = -((cols - 1) * anchoCelda) / 2;

    for (let c = 0; c <= cols; c++) {
      const x = offsetX + c * anchoCelda - anchoCelda / 2;
      for (const z of [-2.4, -0.8, 0.8, 2.4]) {
        const poste = new THREE.Mesh(new THREE.BoxGeometry(0.1, niveles * altoNivel + 0.4, 0.1), posteMat);
        poste.position.set(x, (niveles * altoNivel + 0.4) / 2, z);
        scene.add(poste);
      }
    }

    for (let n = 1; n <= niveles; n++) {
      const y = n * altoNivel - 0.1;
      for (const z of [-2.4, -0.8, 0.8, 2.4]) {
        const viga = new THREE.Mesh(new THREE.BoxGeometry(cols * anchoCelda, 0.09, 0.09), vigaMat);
        viga.position.set(0, y, z);
        scene.add(viga);
      }
    }

    // Pallets activos (madera + carga azul/celeste)
    const maderaMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 });
    const cargaMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.1 });

    lotes.forEach((lote, idx) => {
      const lado = idx % 2 === 0 ? -1.6 : 1.6;
      const slot = Math.floor(idx / 2);
      const col = slot % cols;
      const niv = Math.floor(slot / cols) % niveles;

      const x = offsetX + col * anchoCelda;
      const yBase = niv * altoNivel;

      const basePallet = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.16, 1.2), maderaMat);
      basePallet.position.set(x, yBase + 0.08, lado);
      scene.add(basePallet);

      const caja = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.05, 1.1), cargaMat.clone());
      caja.position.set(x, yBase + 0.7, lado);
      caja.userData = { lote };
      scene.add(caja);
      this.palletMeshes.push(caja);
    });

    // Clic sobre pallets
    renderer.domElement.addEventListener('click', (ev: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, camera);
      const hits = this.raycaster.intersectObjects(this.palletMeshes);
      this.palletMeshes.forEach(m => (m.material as THREE.MeshStandardMaterial).color.set('#38bdf8'));
      if (hits.length > 0) {
        const hitMesh = hits[0].object as THREE.Mesh;
        (hitMesh.material as THREE.MeshStandardMaterial).color.set('#4ade80');
        this.palletSeleccionado = hitMesh.userData['lote'];
      }
    });

    const animate = () => {
      this.animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();
  }
}
