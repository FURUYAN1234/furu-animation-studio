import tarfile,sys
if __name__=='__main__':
    if not hasattr(tarfile,'data_filter'):raise RuntimeError('Ubuntu の python3 を更新してください')
    with tarfile.open(sys.argv[1]) as archive:
        archive.extractall(sys.argv[2],filter='data')
