#!/bin/bash

sudo apt update
sudo apt install nano mc htop samba

cd ~
mkdir www
cd ~/www

sudo nano /etc/netplan/00-installer-config.yaml

```bash
# This is the network config written by 'subiquity'
network:
  ethernets:
    ens18:
      dhcp4: false
      dhcp6: false
      addresses:
       - 192.168.0.21/24
      routes:
       - to: default
         via: 192.168.0.1
      nameservers:
        addresses:
          - 1.1.1.1
          - 2.2.2.2

      match:
        macaddress: bc:24:11:b3:54:8c
      set-name: ens18
  version: 2
```

sudo netplan apply

## WWW service

Copy web files to `/root/www`, then install the systemd service:

```bash
cp /path/to/gssh/www/cfg/gssh-www.service /etc/systemd/system/gssh-www.service
systemctl daemon-reload
systemctl enable gssh-www
systemctl start gssh-www
systemctl status gssh-www
```

Serves on port **8099**. Logs: `journalctl -u gssh-www -f`