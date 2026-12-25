# simulador-de-rata-y-raton

Simulador de vida en 3D de una rata y un ratón que conviven en un terrario. Se les da de comer, se les acaricia y se vigilan sus necesidades mientras comen, beben, duermen, se asean, exploran y corren en la rueda.

![Render en Blender](blender/render_blender.png)

## Abrirlo

La página carga modelos y texturas, así que necesita un servidor local (no funciona con doble clic) y conexión para descargar three.js:

```sh
python3 -m http.server 8000 --directory web
```

Después abre <http://localhost:8000>. Requiere WebGL 2.

El botón «Detalle» alterna entre el modo alto (hebras reales y efecto de cámara) y el ligero, que es el de partida en móviles. Si el equipo va justo, la página baja la calidad sola.

## Contenido

- `web/`: el simulador. `main.js` (conducta, necesidades e interfaz), `animal.js` (animación procedural), `pelaje.js` (sombreadores del pelo y la piel), `hebras.js` (pelo hebra a hebra), `ojos.js` (iris, párpados y venas), `camara.js` (oclusión, sombras de contacto y profundidad de campo), `mundo.js` (terrario y alimentos).
- `web/luz/`: HDRI «apartment» de Poly Haven (CC0), tomado de `@pmndrs/assets`.
- `blender/`: `roedores.py` genera los modelos con código; `roedores.blend` es la escena editable.
- `texturas_originales/`: imágenes de Higgsfield a 2K. `web/tex/` contiene las versiones de 1024 px.

## Regenerar los modelos

```sh
pip install bpy numpy scipy scikit-image
python blender/roedores.py web --solo rata
python blender/roedores.py web --solo raton
python blender/roedores.py blender --render   # roedores.blend y render.png
```
