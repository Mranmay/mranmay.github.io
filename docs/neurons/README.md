# Sources for the 150 V1 neurons

The homepage and the neuron explorer use 150 cells from mouse primary visual cortex in MICrONS `minnie65_public`, materialization **v1300**. The [cell manifest](cohort-v1300.csv) lists every displayed nucleus, its segmentation root ID at this release, its skeleton file and SHA-256, its soma position in the EM volume, and its matched functional recording key where available. Root IDs are 64-bit integers. Import them as text when using a spreadsheet. [Release manifest](https://tutorial.microns-explorer.org/release_manifests/version-1300.html) · [Data status and proofreading](https://tutorial.microns-explorer.org/proofreading.html)

## Inspect a neuron in the original EM

1. Open the [EM and segmentation centered on nucleus 294570][focus-em]. The grayscale sections show the original electron microscopy. The colored overlay shows the matching v1300 segmentation. Toggle the segmentation layer to see the tissue underneath.
2. To inspect another neuron, copy its three `soma_em_` values from the cell manifest, in x, y, z order. Paste them into Neuroglancer’s position control and press Enter. The linked view uses 8 × 8 × 40 nm coordinates.
3. Right-click the **v1300** layer tab, select **Segments**, and paste the cell’s `root_id` into the segment list. Hide the previously selected segment to inspect the new cell alone. [Neuroglancer controls](https://tutorial.microns-explorer.org/neuroglancer-basic.html) · [EM source layers](https://tutorial.microns-explorer.org/static-repositories.html#electron-microscopy-images)

## Skeletons and soma surfaces

Each manifest row links directly to the release SWC. The seven columns give sample ID, compartment, native x/y/z and radius in micrometres, and parent ID. A parent of −1 identifies the root. The cohort has 102 dendrite reconstructions and 48 proofread reconstructions with traced axons. To check a download, hash the unmodified SWC bytes with SHA-256 and compare them to the row. For example, nucleus **294570** corresponds to root **864691135773460043** and its source skeleton contains **8,405 nodes**. [Example SWC](https://storage.googleapis.com/microns-static-links/skel/swc/proofread/864691135773460043.swc) · [MICrONS static sources](https://tutorial.microns-explorer.org/static-repositories.html)

The soma is a surface cropped from the same root’s segmentation mesh at level of detail 2. To retrieve an individual source mesh with the Python package `cloud-volume`, substitute any manifest root ID in this example. The returned mesh vertices are in nanometres.

```python
from cloudvolume import CloudVolume

root_id = 864691135773460043
volume = CloudVolume("precomputed://gs://iarpa_microns/minnie/minnie65/seg_m1300", use_https=True)
mesh = volume.mesh.get(root_id, lod=2)[root_id]
```

The displayed soma uses the largest contiguous membrane patch inside a sphere centered on the SWC root. The radius is the larger of 12.5 µm and 2.1 times the SWC soma radius. The manifest gives the radius for each neuron. The example uses a 12.726 µm crop, reduced from 9,197 triangles to 850. The whole scene uses one rigid pial coordinate transform. Branch centerlines and membranes are simplified for display, and long axons are clipped to the local scene. Across all 150 cells, the 95th-percentile deviation of source samples from the matching displayed centerline was 1.01 µm for dendrites and 1.28 µm for axons. Sampled membrane surfaces at their displayed positions differed from their source patches by 0.51 µm at the 95th percentile. These comparisons quantify display simplification of the released reconstruction. [Mesh download guide](https://tutorial.microns-explorer.org/quickstart_notebooks/06-cloudvolume-download-mesh.html) · [Mesh source metadata](https://storage.googleapis.com/iarpa_microns/minnie/minnie65/seg_m1300/mesh/info)

## Connections and the eight located contacts

Filtering the v1300 `connections_with_nuclei` table to pairs of distinct displayed root IDs gives **529 directed connections and 1,076 synapses**. The `n_syn` field counts contacts for each directed pair. Nucleus 294570 receives 32 synapses from 12 displayed input partners and makes nine synapses onto six displayed output partners. [Connection table, compressed CSV](https://storage.googleapis.com/mat_dbs/public/minnie65_phase3_v1/v1300/connections_with_nuclei.csv.gz) · [Column definitions](https://storage.googleapis.com/mat_dbs/public/minnie65_phase3_v1/v1300/connections_with_nuclei_header.csv)

The explorer also has individual 3D positions for eight contacts from the available site-level records. The table below gives the native synapse IDs for a targeted lookup in `synapses_pni_2`. These eight are a subset of the 1,076. A traveling pulse is an illustration of activation. The connection count alone gives no contact position or measured propagation time. [Query individual synapses](https://tutorial.microns-explorer.org/quickstart_notebooks/04-cave-query-synapses.html)

| Synapse ID | Presynaptic nucleus | Postsynaptic nucleus |
| --- | --- | --- |
| 100371892 | 225881 | 224357 |
| 138448153 | 299253 | 256702 |
| 131581143 | 258363 | 256702 |
| 115531420 | 260706 | 256702 |
| 180049187 | 262892 | 298162 |
| 150666346 | 224188 | 300897 |
| 172091328 | 256451 | 300897 |
| 161129378 | 256449 | 300897 |

## Direction and orientation responses

For **104 cells**, recorded mean responses (`rate_dir`) are available for 16 motion directions spaced by 22.5°. Structural identifiers were checked against the v1300 nucleus registry, and the recording is keyed by **session, scan index, unit ID**. Each curve is divided by its own directional peak. The orientation view averages the two opposite directions for each of its eight displayed orientations. The separately fitted preferred orientation can fall between those bins. The 46 rows with empty recording keys have no matched curve in this export. The source summaries do not provide the underlying individual trials or their uncertainty. [Functional data and structural correspondence](https://tutorial.microns-explorer.org/background.html) · [Coregistration tables](https://tutorial.microns-explorer.org/annotation-tables.html#functional-coregistration-tables)

## Credit

Anatomical and functional data are from the MICrONS Consortium et al., “Functional connectomics spanning multiple areas of mouse visual cortex,” *Nature* **640**, 435–447 (2025). Mranmay Shetty’s portfolio presents a selected, cropped, simplified and colorized visualization with illustrative activity under Creative Commons Attribution 4.0. [Paper](https://doi.org/10.1038/s41586-025-08790-w) · [MICrONS citation policy](https://www.microns-explorer.org/citation-policy) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

[focus-em]: https://spelunker.cave-explorer.org/#!%7B%22dimensions%22%3A%7B%22x%22%3A%5B8e-09%2C%22m%22%5D%2C%22y%22%3A%5B8e-09%2C%22m%22%5D%2C%22z%22%3A%5B4e-08%2C%22m%22%5D%7D%2C%22position%22%3A%5B93472.0%2C70992.0%2C21399.0%5D%2C%22crossSectionScale%22%3A1%2C%22projectionScale%22%3A1024%2C%22layers%22%3A%5B%7B%22type%22%3A%22image%22%2C%22name%22%3A%22EM%22%2C%22source%22%3A%22precomputed%3A%2F%2Fgs%3A%2F%2Fiarpa_microns%2Fminnie%2Fminnie65%2Fem%22%7D%2C%7B%22type%22%3A%22segmentation%22%2C%22name%22%3A%22v1300%22%2C%22source%22%3A%22precomputed%3A%2F%2Fgs%3A%2F%2Fiarpa_microns%2Fminnie%2Fminnie65%2Fseg_m1300%22%2C%22segments%22%3A%5B%22864691135773460043%22%5D%7D%5D%2C%22layout%22%3A%224panel%22%7D
