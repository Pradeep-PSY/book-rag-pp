
terraform {
  required_version = ">= 1.5.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 7.0"
    }

    external = {
      source  = "hashicorp/external"
      version = "~> 2.3"
    }
  }
}

# Get access token from the active gcloud account
data "external" "gcloud_token" {
  program = ["bash", "-c", <<-EOT
    TOKEN=$(gcloud auth print-access-token 2>/dev/null)

    if [ -z "$TOKEN" ]; then
      echo '{"error":"gcloud authentication failed"}' >&2
      exit 1
    fi

    printf '{"access_token":"%s"}' "$TOKEN"
  EOT
  ]
}

# Configure Google Cloud provider
provider "google" {
  project      = var.project_id
  region       = var.region
  zone         = var.zone
  access_token = data.external.gcloud_token.result.access_token
}

# Create a custom VPC
resource "google_compute_network" "vm_network" {
  name                    = "terraform-vm-network"
  auto_create_subnetworks = false
}

# Create subnet
resource "google_compute_subnetwork" "vm_subnet" {
  name          = "terraform-vm-subnet"
  ip_cidr_range = "10.10.0.0/24"
  region        = var.region
  network       = google_compute_network.vm_network.id
}

# Allow SSH only from your IP
resource "google_compute_firewall" "allow_ssh" {
  name    = "terraform-allow-ssh"
  network = google_compute_network.vm_network.name

  allow {
    protocol = "tcp"
    ports    = ["22"]
  }

  source_ranges = var.ssh_source_ranges
  target_tags   = ["allow-ssh"]
}

# Create Ubuntu VM
resource "google_compute_instance" "ubuntu_vm" {
  name         = "my-ubuntu-vm"
  machine_type = "e2-micro"
  zone         = var.zone

  tags = ["allow-ssh"]

  boot_disk {
    initialize_params {
      image = "ubuntu-os-cloud/ubuntu-2404-lts-amd64"
      size  = 30
      type  = "pd-standard"
    }
  }

  network_interface {
    subnetwork = google_compute_subnetwork.vm_subnet.id

    access_config {}
  }

  metadata = {
    ssh-keys = "${var.ssh_user}:${trimspace(file(pathexpand(var.public_key_path)))}"
  }
}
