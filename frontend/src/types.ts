export interface ImageMeta {
  filename: string;
  has_label: boolean;
  bbox_count: number;
  thumbnail_url: string;
}

export interface BBox {
  class_id: number;
  x_center: number;
  y_center: number;
  width: number;
  height: number;
}

export interface ClassDef {
  id: number;
  name: string;
}

export interface Dataset {
  id: string;
  path: string;
  name: string;
  image_count: number;
  labeled_count: number;
}
